import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, X, Upload, Plus, MapPin, QrCode, Search } from 'lucide-react';
import { Modal } from './Modal';
import { Button } from '../button/Button';
import { CustomSelect } from '@/shared/ui/select';
import successIcon from '@/assets/images/success.svg';
import { classNames } from '@/shared/utils/classNames';
import { useAuthSession } from '@/shared/context/useAuthSession';
import { apiRequest } from '@/shared/lib/api/client';
import { unwrapApiData } from '@/shared/lib/api/envelope';
import { env } from '@/shared/lib/config/env';
import { ReuseSafetyNotice } from '@/shared/ui/reuse/ReuseSafetyNotice';
import { classifyImageWithWorker, isVisionWorkerEnabled, type CatalogHint } from '@/shared/lib/vision/visionClassifier';
import { CameraCapture } from '@/shared/ui/camera/CameraCapture';
import { PhotoCutoutPreview } from '@/shared/ui/camera/PhotoCutoutPreview';
import { saveProfilePostcode } from '@/shared/lib/profile/profilePostcode';
import { planPickupLocation, savePickupPostcode } from '@/shared/lib/profile/pickupListing';
import { useToast } from '@/shared/ui/toast/useToast';
import { showsHandoffQr } from '@/features/items/lib/handoffQr';

interface ListItemDialogProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedShop?: ListItemDialogShop | null;
}

export interface ListItemDialogShop {
  readonly id: string;
  readonly name: string;
  readonly postcode: string;
  readonly address: string;
}

interface CreateItemRequest {
  readonly title: string;
  readonly description?: string;
  readonly condition: 'new' | 'like_new' | 'good' | 'fair' | 'poor';
  readonly category: string;
  readonly images?: readonly {
    readonly url: string;
    readonly altText?: string;
  }[];
  readonly address_line: string;
  readonly postcode: string;
  readonly pickup_option: 'donate' | 'exchange';
  readonly dropoff_location_id?: string;
}

interface CreatedPickupLocation {
  readonly title: string;
  readonly address: string;
}

interface UploadedPhoto {
  readonly id: string;
  readonly previewUrl: string;
  readonly cloudinaryUrl: string | null;
  readonly cutoutUrl: string | null;
  readonly deleteToken: string | null;
  readonly isUploading: boolean;
  readonly error: string | null;
}

const CATEGORIES = [
  'Electronics',
  'Furniture',
  'Clothing',
  'Books',
  'Sports Equipment',
  'Home Decor',
  'Other',
];

const LISTING_CATEGORIES: Partial<Record<CatalogHint['category'], string>> = {
  electronics: 'Electronics', furniture: 'Furniture', clothing: 'Clothing', books: 'Books',
};

const CONDITIONS = [
  { value: 'new', label: 'New' },
  { value: 'like_new', label: 'Like New' },
  { value: 'good', label: 'Good' },
  { value: 'fair', label: 'Fair' },
  { value: 'poor', label: 'Poor' },
] as const;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0
    ? value
    : null;
}

function stripWrappingQuotes(value: string): string {
  return value.replace(/^['"]|['"]$/g, '');
}

const cloudinaryCloudName = stripWrappingQuotes(env.cloudinaryCloudName.trim());
const cloudinaryUploadPreset = stripWrappingQuotes(env.cloudinaryUploadPreset.trim());
const cloudinaryFolder = stripWrappingQuotes(env.cloudinaryFolder.trim());

function getCloudinaryUploadUrl(): string {
  return `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudinaryCloudName)}/image/upload`;
}

function getCloudinaryDeleteUrl(): string {
  return `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudinaryCloudName)}/delete_by_token`;
}

function hasCloudinaryConfig(): boolean {
  return cloudinaryCloudName.length > 0 && cloudinaryUploadPreset.length > 0;
}

async function uploadPhotoToCloudinary(file: File): Promise<{
  readonly cloudinaryUrl: string;
  readonly deleteToken: string | null;
}> {
  if (!hasCloudinaryConfig()) {
    throw new Error('Image upload is temporarily unavailable. Please try again later.');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', cloudinaryUploadPreset);

  if (cloudinaryFolder) {
    formData.append('folder', cloudinaryFolder);
  }

  const response = await fetch(getCloudinaryUploadUrl(), {
    method: 'POST',
    body: formData,
  });
  const payload = asRecord(await response.json().catch(() => null));
  if (!response.ok) {
    throw new Error('Unable to upload this image right now. Please try again or choose another photo.');
  }

  const cloudinaryUrl =
    readString(payload?.secure_url) ?? readString(payload?.url);
  if (!cloudinaryUrl) {
    throw new Error('The image could not be saved. Please try uploading it again.');
  }

  return {
    cloudinaryUrl,
    deleteToken: readString(payload?.delete_token),
  };
}

async function deletePhotoFromCloudinary(deleteToken: string): Promise<void> {
  if (!deleteToken || !cloudinaryCloudName) {
    return;
  }

  const response = await fetch(getCloudinaryDeleteUrl(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ token: deleteToken }).toString(),
  });

  if (!response.ok) {
    throw new Error('Unable to delete uploaded image from Cloudinary.');
  }
}

const inputClassName =
  'h-11 w-full rounded-tc-md border border-tc-brand-control bg-white px-3.5 text-sm text-tc-brand-ink outline-none placeholder:text-tc-brand-muted focus:border-tc-brand-deep focus:ring-2 focus:ring-tc-brand-mint';

export const ListItemDialog: React.FC<ListItemDialogProps> = ({
  isOpen,
  onClose,
  preselectedShop = null,
}) => {
  const { user, refreshUser } = useAuthSession();
  const [locationType, setLocationType] = useState<'address' | 'shop'>(
    preselectedShop ? 'shop' : 'address',
  );
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [photoHint, setPhotoHint] = useState<CatalogHint | null>(null);
  const [isIdentifyingPhoto, setIsIdentifyingPhoto] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedCondition, setSelectedCondition] = useState<string>('');
  const [itemName, setItemName] = useState('');
  const [itemDescription, setItemDescription] = useState('');
  const [pickupAddressLine, setPickupAddressLine] = useState('');
  // null until edited: the field shows the last saved postcode, else the profile one.
  const [pickupPostcodeInput, setPickupPostcodeInput] = useState<string | null>(null);
  const [savedPostcode, setSavedPostcode] = useState<string | null>(null);
  const [postcodeError, setPostcodeError] = useState<string | null>(null);
  const { info } = useToast();
  const [isSuccess, setIsSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);

  const [shopSearchQuery, setShopSearchQuery] = useState('');
  const [nearbyShops, setNearbyShops] = useState<ListItemDialogShop[]>([]);
  const [selectedShopId, setSelectedShopId] = useState('');
  const [isLoadingShops, setIsLoadingShops] = useState(false);
  const [shopsError, setShopsError] = useState<string | null>(null);

  const [createdQrCodeUrl, setCreatedQrCodeUrl] = useState<string | null>(null);
  const [createdPickupLocation, setCreatedPickupLocation] = useState<CreatedPickupLocation | null>(null);
  const [createdPickupOption, setCreatedPickupOption] = useState<CreateItemRequest['pickup_option'] | null>(null);
  const [qrDownloadError, setQrDownloadError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const removedPhotoIdsRef = useRef<Set<string>>(new Set());
  const identifyingPhotoId = useRef<string | null>(null);

  const selectedConditionLabel =
    CONDITIONS.find((condition) => condition.value === selectedCondition)?.label ?? '';
  const hasUploadingPhotos = photos.some((photo) => photo.isUploading);

  const selectedShop = useMemo(() => {
    if (!selectedShopId) {
      return null;
    }

    const match = nearbyShops.find((shop) => shop.id === selectedShopId);
    if (match) {
      return match;
    }

    if (preselectedShop?.id === selectedShopId) {
      return preselectedShop;
    }

    return null;
  }, [nearbyShops, preselectedShop, selectedShopId]);

  const filteredShops = useMemo(() => {
    const normalizedQuery = shopSearchQuery.trim().toLowerCase();
    if (!normalizedQuery) {
      return nearbyShops;
    }

    return nearbyShops.filter(
      (shop) =>
        shop.name.toLowerCase().includes(normalizedQuery) ||
        shop.postcode.toLowerCase().includes(normalizedQuery) ||
        shop.address.toLowerCase().includes(normalizedQuery),
    );
  }, [nearbyShops, shopSearchQuery]);

  const fetchNearbyShops = async (postcode: string) => {
    const normalizedPostcode = postcode.trim();
    if (!normalizedPostcode) {
      setNearbyShops([]);
      setShopsError('Your profile postcode is required to load nearby partner shops.');
      return;
    }

    try {
      setIsLoadingShops(true);
      setShopsError(null);
      const response = await apiRequest<unknown>(
        `/shops/nearby?postcode=${encodeURIComponent(normalizedPostcode)}&radius_m=5000`,
      );
      const data = unwrapApiData<unknown>(response);
      const shopsData = Array.isArray(data) ? data : [];
      const mapped = shopsData
        .map((entry) => {
          const shop = asRecord(entry);
          if (!shop) {
            return null;
          }

          const id = readString(shop.id);
          const name = readString(shop.name);
          if (!id || !name) {
            return null;
          }

          return {
            id,
            name,
            postcode: readString(shop.postcode) ?? 'N/A',
            address: readString(shop.address_line) ?? 'Address unavailable',
          } satisfies ListItemDialogShop;
        })
        .filter((shop): shop is ListItemDialogShop => shop !== null);

      setNearbyShops(mapped);
    } catch (error) {
      setNearbyShops([]);
      setShopsError(
        error instanceof Error
          ? error.message
          : 'Unable to load nearby partner shops right now.',
      );
    } finally {
      setIsLoadingShops(false);
    }
  };

  const resetFormState = () => {
    photos.forEach((photo) => {
      URL.revokeObjectURL(photo.previewUrl);
      if (photo.isUploading) removedPhotoIdsRef.current.add(photo.id);
    });
    identifyingPhotoId.current = null;
    setIsIdentifyingPhoto(false);
    setPhotoHint(null);
    setIsCameraOpen(false);
    setPhotos([]);
    setSelectedCategory('');
    setSelectedCondition('');
    setItemName('');
    setItemDescription('');
    setPickupAddressLine('');
    setPickupPostcodeInput(null);
    setPostcodeError(null);
    setIsSuccess(false);
    setIsSubmitting(false);
    setSubmitError(null);
    setPhotoUploadError(null);
    setCreatedQrCodeUrl(null);
    setCreatedPickupLocation(null);
    setCreatedPickupOption(null);
    setQrDownloadError(null);
    setShopsError(null);
    setShopSearchQuery(preselectedShop?.name ?? '');
    setSelectedShopId(preselectedShop?.id ?? '');
    setLocationType(preselectedShop ? 'shop' : 'address');
  };

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (preselectedShop) {
      setLocationType('shop');
      setSelectedShopId(preselectedShop.id);
      setShopSearchQuery('');
    }
  }, [isOpen, preselectedShop]);

  useEffect(() => {
    if (!isOpen || locationType !== 'shop') {
      return;
    }

    void fetchNearbyShops(savedPostcode ?? user?.postcode?.trim() ?? '');
  }, [isOpen, locationType, savedPostcode, user?.postcode]);

  useEffect(() => {
    if (!preselectedShop || nearbyShops.some((shop) => shop.id === preselectedShop.id)) {
      return;
    }

    setNearbyShops((current) => [preselectedShop, ...current]);
  }, [nearbyShops, preselectedShop]);

  const cleanupDraftUploads = async (draftPhotos: readonly UploadedPhoto[]) => {
    const photosToDelete = draftPhotos.filter((photo) => photo.deleteToken);
    if (photosToDelete.length === 0) {
      return;
    }

    await Promise.allSettled(
      photosToDelete.map((photo) => deletePhotoFromCloudinary(photo.deleteToken ?? '')),
    );
  };

  const handleClose = () => {
    if (!isSuccess) {
      void cleanupDraftUploads(photos);
    }
    resetFormState();
    onClose();
  };

  const addPhotos = async (files: readonly File[]) => {
    const availableSlots = Math.max(0, 4 - photos.length);
    if (availableSlots === 0) {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    if (!hasCloudinaryConfig()) {
      const unavailableMessage = 'Photo upload is temporarily unavailable. Please try again later.';
      setPhotoUploadError(unavailableMessage);
      setSubmitError(unavailableMessage);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    const selectedFiles = files.slice(0, availableSlots);
    const nextPhotos = selectedFiles.map((file) => {
      const id = typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`;

      return {
        id,
        previewUrl: URL.createObjectURL(file),
        cloudinaryUrl: null,
        cutoutUrl: null,
        deleteToken: null,
        isUploading: true,
        error: null,
      } satisfies UploadedPhoto;
    });
    setPhotoUploadError(null);
    setSubmitError(null);
    setPhotos((currentPhotos) => [...currentPhotos, ...nextPhotos].slice(0, 4));

    const sourcePhoto = nextPhotos[0];
    if (photos.length === 0 && sourcePhoto && env.enableSmartSpot && isVisionWorkerEnabled()) {
      identifyingPhotoId.current = sourcePhoto.id;
      setIsIdentifyingPhoto(true);
      void classifyImageWithWorker(selectedFiles[0], 'listing').then((hint) => {
        if (identifyingPhotoId.current === sourcePhoto.id) setPhotoHint(hint);
      }).catch(() => {
        // Listing remains available if recognition fails.
      }).finally(() => {
        if (identifyingPhotoId.current === sourcePhoto.id) setIsIdentifyingPhoto(false);
      });
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    await Promise.all(
      selectedFiles.map(async (file, index) => {
        const photoEntry = nextPhotos[index];
        if (!photoEntry) {
          return;
        }

        try {
          const uploadedPhoto = await uploadPhotoToCloudinary(file);
          if (removedPhotoIdsRef.current.has(photoEntry.id)) {
            removedPhotoIdsRef.current.delete(photoEntry.id);
            if (uploadedPhoto.deleteToken) {
              await deletePhotoFromCloudinary(uploadedPhoto.deleteToken);
            }
            return;
          }

          setPhotos((currentPhotos) =>
            currentPhotos.map((photo) =>
              photo.id === photoEntry.id
                ? {
                    ...photo,
                    cloudinaryUrl: uploadedPhoto.cloudinaryUrl,
                    deleteToken: uploadedPhoto.deleteToken,
                    isUploading: false,
                    error: null,
                  }
                : photo,
            ),
          );
        } catch (error) {
          if (removedPhotoIdsRef.current.has(photoEntry.id)) {
            removedPhotoIdsRef.current.delete(photoEntry.id);
            return;
          }

          const uploadFailureMessage =
            error instanceof Error
              ? error.message
              : 'Unable to upload this image right now.';

          setPhotoUploadError(uploadFailureMessage);
          setPhotos((currentPhotos) =>
            currentPhotos.map((photo) =>
              photo.id === photoEntry.id
                ? {
                    ...photo,
                    isUploading: false,
                    error: uploadFailureMessage,
                  }
                : photo,
            ),
          );
        }
      }),
    );
  };

  const removePhoto = async (photoId: string) => {
    const targetPhoto = photos.find((photo) => photo.id === photoId);
    if (!targetPhoto) {
      return;
    }
    if (identifyingPhotoId.current === photoId) {
      identifyingPhotoId.current = null;
      setPhotoHint(null);
      setIsIdentifyingPhoto(false);
    }

    removedPhotoIdsRef.current.add(photoId);
    URL.revokeObjectURL(targetPhoto.previewUrl);
    const remainingPhotos = photos.filter((photo) => photo.id !== photoId);
    setPhotos(remainingPhotos);
    if (!remainingPhotos.some((photo) => photo.error)) {
      setPhotoUploadError(null);
    }

    if (!targetPhoto.deleteToken) {
      return;
    }

    try {
      await deletePhotoFromCloudinary(targetPhoto.deleteToken);
      removedPhotoIdsRef.current.delete(photoId);
    } catch {
      setSubmitError('Image removed from your draft, but its saved copy could not be deleted. Please contact support.');
    }
  };

  const handleListAction = async () => {
    const normalizedItemName = itemName.trim();
    const normalizedCategory = selectedCategory.trim();
    const normalizedDescription = itemDescription.trim();
    const profilePostcode = savedPostcode ?? user?.postcode?.trim() ?? '';
    const usingAddress = locationType === 'address';
    const resolvedShop = selectedShop ?? preselectedShop;

    if (!normalizedItemName || !normalizedCategory || !selectedCondition) {
      setSubmitError('Please provide item name, category and condition before listing.');
      return;
    }

    const plan = planPickupLocation({
      locationType,
      postcodeInput: pickupPostcodeInput,
      profilePostcode,
      addressLine: pickupAddressLine,
      shop: resolvedShop ?? null,
    });
    if (!plan.ok) {
      if (plan.field === 'postcode') setPostcodeError(plan.message);
      else setSubmitError(plan.message);
      return;
    }

    if (photos.some((photo) => photo.isUploading)) {
      setSubmitError('Please wait for all image uploads to finish.');
      return;
    }

    if (photos.some((photo) => photo.error || !photo.cloudinaryUrl)) {
      const failedMessage = 'One or more images failed to upload. Remove failed images and try again.';
      setPhotoUploadError(failedMessage);
      setSubmitError(failedMessage);
      return;
    }

    const uploadedImages = photos
      .map((photo) => photo.cutoutUrl ?? photo.cloudinaryUrl)
      .filter((photoUrl): photoUrl is string => Boolean(photoUrl))
      .map((photoUrl) => ({
        url: photoUrl,
        altText: normalizedItemName,
      }));

    // Matches backend OpenAPI `CreateItemDto` field names and enums.
    const payload: CreateItemRequest = {
      title: normalizedItemName,
      description: normalizedDescription.length > 0 ? normalizedDescription : undefined,
      condition: selectedCondition as CreateItemRequest['condition'],
      category: normalizedCategory,
      images: uploadedImages.length > 0 ? uploadedImages : undefined,
      ...plan.location,
    };

    try {
      setIsSubmitting(true);
      setSubmitError(null);
      setPostcodeError(null);

      // Saved before the item is created, so it stays saved even if creating the item fails.
      if (plan.postcodeToSave) {
        const saved = await savePickupPostcode(plan.postcodeToSave, { save: saveProfilePostcode, refreshUser });
        if (saved.kind === 'field-error') {
          setPostcodeError(saved.message);
          return;
        }
        if (saved.kind === 'saved') setSavedPostcode(saved.postcode);
        // The item still carries this postcode; only the profile copy was not updated.
        else info('Postcode not saved', 'We will list your item, but your profile postcode was not updated.');
      }

      const response = await apiRequest<unknown, CreateItemRequest>('/items', {
        method: 'POST',
        body: payload,
      });
      const responseData = asRecord(unwrapApiData<unknown>(response));
      const qrCodeUrl = readString(responseData?.qr_code);

      setCreatedQrCodeUrl(qrCodeUrl);
      setCreatedPickupOption(payload.pickup_option);
      setCreatedPickupLocation({
        title: usingAddress ? 'My Address' : resolvedShop?.name ?? 'Partner Shop',
        address: `${plan.location.address_line}, ${plan.location.postcode}`,
      });
      setIsSuccess(true);
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'Unable to create listing right now. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveQrCode = async () => {
    if (!createdQrCodeUrl) {
      setQrDownloadError('QR code is not available yet.');
      return;
    }

    try {
      setQrDownloadError(null);
      const response = await fetch(createdQrCodeUrl);
      if (!response.ok) {
        throw new Error('Unable to download QR code right now.');
      }

      const blob = await response.blob();
      const downloadUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = downloadUrl;
      anchor.download = `trucycle-qr-${Date.now()}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(downloadUrl);
    } catch (error) {
      const fallbackLink = document.createElement('a');
      fallbackLink.href = createdQrCodeUrl;
      fallbackLink.target = '_blank';
      fallbackLink.rel = 'noopener noreferrer';
      fallbackLink.click();

      setQrDownloadError(
        error instanceof Error
          ? `${error.message} Opened QR code in a new tab instead.`
          : 'Opened QR code in a new tab because download was not available.',
      );
    }
  };

  if (isSuccess) {
    const pickupTitle = createdPickupLocation?.title ?? 'Pickup Location';
    const pickupAddress = createdPickupLocation?.address ?? 'Location unavailable';

    return (
      <Modal isOpen={isOpen} onClose={handleClose} hideCloseButton containerClassName="max-w-[520px]">
        <div className="relative flex flex-col gap-4 p-6 pt-8">
          <button
            className="absolute right-4 top-4 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-tc-brand-soft text-tc-brand-ink transition hover:bg-tc-brand-line"
            onClick={handleClose}
          >
            <X size={20} />
          </button>

          <div className="flex justify-center">
            <img src={successIcon} alt="Success" className="h-[100px] w-[100px]" />
          </div>

          <div className="text-center">
            <h2 className="text-xl leading-7 font-semibold tracking-[-0.015em] text-tc-brand-ink">Congratulations!</h2>
            <p className="mt-1 text-sm leading-5 text-tc-brand-body">Your listing is live</p>
          </div>

          <div className="rounded-tc-md bg-tc-brand-soft p-4">
            <h4 className="text-base font-semibold text-tc-brand-ink">{itemName || 'Untitled item'}</h4>
            <p className="mt-2 text-sm text-tc-brand-body">
              Category: <span className="font-semibold text-tc-brand-ink">{selectedCategory || 'Electronics'}</span>
            </p>
            <p className="text-sm text-tc-brand-body">
              Condition: <span className="font-semibold text-tc-brand-ink">{selectedConditionLabel || 'Like New'}</span>
            </p>
          </div>

          {showsHandoffQr(createdPickupOption) ? (
            <div className="rounded-tc-lg border border-tc-brand-line bg-tc-brand-haze p-4 text-center">
              <div className="mx-auto mb-2 flex h-72 w-72 max-w-full items-center justify-center rounded-tc-md bg-white p-2">
                {createdQrCodeUrl ? (
                  <img
                    src={createdQrCodeUrl}
                    alt="Listing QR code"
                    className="h-full w-full rounded-tc-sm object-contain"
                  />
                ) : (
                  <QrCode size={52} className="text-tc-brand-deep" strokeWidth={1.5} />
                )}
              </div>
              <p className="text-sm text-tc-brand-body">
                Share this QR code with potential collectors or use it at handoff.
              </p>
              {createdQrCodeUrl ? null : (
                <p className="mt-2 text-sm text-tc-brand-danger">QR code was not returned for this listing.</p>
              )}
            </div>
          ) : null}

          <div className="rounded-tc-md border border-tc-brand-mintLine bg-tc-brand-mintSoft p-4">
            <div className="flex items-start gap-2">
              <MapPin size={18} className="mt-0.5 shrink-0 text-tc-brand-deep" />
              <div>
                <h4 className="text-sm font-semibold text-tc-brand-ink">{pickupTitle}</h4>
                <p className="text-[13px] leading-5 text-tc-brand-body">{pickupAddress}</p>
              </div>
            </div>
          </div>

          <p className="text-sm text-tc-brand-body">Keep your listing up to date if availability or condition changes.</p>

          {qrDownloadError ? <p className="text-[13px] leading-5 text-tc-brand-danger">{qrDownloadError}</p> : null}

          <div className="flex justify-end gap-3 border-t border-tc-brand-line pt-4">
            <Button variant="secondary" onClick={handleClose}>Done</Button>
            {showsHandoffQr(createdPickupOption) ? (
              <Button variant="primary" onClick={() => { void handleSaveQrCode(); }} disabled={!createdQrCodeUrl}>
                Save QR Code
              </Button>
            ) : null}
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} hideCloseButton containerClassName="max-w-[620px]">
      <div className="flex max-h-[90vh] flex-col">
        <header className="flex items-start justify-between gap-4 border-b border-tc-brand-line px-6 pb-4 pt-6">
          <div>
            <h2 className="text-xl leading-7 font-semibold tracking-[-0.015em] text-tc-brand-ink">List an Item</h2>
            <p className="mt-1 text-sm leading-5 text-tc-brand-body">Offer items that are still good to use</p>
          </div>
          <button
            type="button"
            aria-label="Close listing"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-tc-brand-soft text-tc-brand-ink transition hover:bg-tc-brand-line"
            onClick={handleClose}
          >
            <X size={20} />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <ReuseSafetyNotice />
          <div className="space-y-2">
            <label className="text-sm font-semibold text-tc-brand-ink">Photos</label>
            <input
              type="file"
              ref={fileInputRef}
              onChange={(event) => {
                const files = Array.from(event.currentTarget.files ?? []);
                event.currentTarget.value = '';
                if (files.length > 0) void addPhotos(files);
              }}
              multiple
              accept="image/*"
              className="hidden"
            />
            <div className="flex flex-wrap gap-3">
              {photos.map((photo, index) => (
                <div key={photo.id} className="relative h-20 w-20 overflow-hidden rounded-tc-md border border-tc-brand-line">
                  <img src={photo.cutoutUrl ?? photo.previewUrl} alt={`Upload ${index + 1}`} className="h-full w-full object-cover" />
                  {photo.isUploading ? (
                    <div className="absolute inset-0 flex items-center justify-center bg-tc-brand-ink/55">
                      <span className="text-[10px] font-semibold text-white">Uploading...</span>
                    </div>
                  ) : null}
                  {photo.error ? (
                    <div className="absolute inset-x-0 bottom-0 bg-tc-brand-danger px-1 py-0.5 text-center text-[10px] font-semibold text-white">
                      Failed
                    </div>
                  ) : null}
                  <button
                    className="absolute right-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-white text-tc-brand-danger shadow-tc-card"
                    onClick={() => {
                      void removePhoto(photo.id);
                    }}
                    title="Remove photo"
                    disabled={isSubmitting}
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
              {photos.length < 4 && !isCameraOpen ? (
                <>
                  <button type="button"
                    className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-tc-md border border-dashed border-tc-brand-control bg-tc-brand-haze text-tc-brand-deep transition hover:bg-tc-brand-soft disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isSubmitting}
                  >
                    <Upload size={20} />
                    <span className="text-xs font-medium">Add photo</span>
                  </button>
                  <button type="button"
                    className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-tc-md border border-dashed border-tc-brand-control bg-tc-brand-haze text-tc-brand-deep transition hover:bg-tc-brand-soft disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={() => setIsCameraOpen(true)}
                    disabled={isSubmitting}
                  >
                    <Camera size={20} />
                    <span className="text-[11px] font-medium">Take photo</span>
                  </button>
                </>
              ) : null}
            </div>
            {photoUploadError ? (
              <p role="alert" className="rounded-tc-md border border-tc-brand-dangerLine bg-tc-brand-dangerSoft px-3 py-2 text-sm text-tc-brand-danger">
                {photoUploadError}
              </p>
            ) : null}
            {photos[0]?.cloudinaryUrl ? (
              <PhotoCutoutPreview key={photos[0].id} originalUrl={photos[0].cloudinaryUrl}
                selectedUrl={photos[0].cutoutUrl} disabled={isSubmitting}
                onChange={(cutoutUrl) => {
                  const coverId = photos[0].id;
                  setPhotos((current) => current.map((photo) => photo.id === coverId ? { ...photo, cutoutUrl } : photo));
                }} />
            ) : null}
            {isCameraOpen ? <CameraCapture onCancel={() => setIsCameraOpen(false)} onCapture={(file) => {
              setIsCameraOpen(false);
              void addPhotos([file]);
            }} /> : null}
            {isIdentifyingPhoto ? <p role="status" className="text-xs text-tc-brand-body">Identifying the item…</p> : null}
            {photoHint ? (
              <div className="flex flex-wrap items-center gap-2 text-sm text-tc-brand-ink">
                <span>Suggested item: {photoHint.displayLabel}</span>
                <Button type="button" variant="secondary" disabled={isSubmitting} onClick={() => {
                  setItemName((current) => current.trim() ? current : photoHint.displayLabel);
                  setSelectedCategory((current) => current || LISTING_CATEGORIES[photoHint.category] || '');
                  setPhotoHint(null);
                }}>Use suggestion</Button>
                <Button type="button" variant="secondary" onClick={() => setPhotoHint(null)}>Dismiss suggestion</Button>
              </div>
            ) : null}
            <p className="text-xs leading-4 text-tc-brand-muted">You can upload up to 4 photos. First photo will be the cover image.</p>
          </div>

          <div className="space-y-2">
            <label htmlFor="list-item-name" className="text-sm font-semibold text-tc-brand-ink">Item Name</label>
            <input
              id="list-item-name"
              type="text"
              className={inputClassName}
              placeholder="e.g., iPhone 12Pro - 128GB"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-semibold text-tc-brand-ink">Category</label>
            <CustomSelect
              value={selectedCategory}
              options={CATEGORIES.map((category) => ({ value: category, label: category }))}
              placeholder="Select"
              onChange={setSelectedCategory}
              buttonClassName={inputClassName}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-semibold text-tc-brand-ink">Condition</label>
            <CustomSelect
              value={selectedCondition}
              options={CONDITIONS.map((condition) => ({ value: condition.value, label: condition.label }))}
              placeholder="Select"
              onChange={setSelectedCondition}
              buttonClassName={inputClassName}
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="list-item-description" className="text-sm font-semibold text-tc-brand-ink">Description (optional)</label>
            <textarea
              id="list-item-description"
              className="min-h-24 w-full resize-none rounded-tc-md border border-tc-brand-control bg-white px-3.5 py-3 text-sm text-tc-brand-ink outline-none placeholder:text-tc-brand-muted focus:border-tc-brand-deep focus:ring-2 focus:ring-tc-brand-mint"
              placeholder="Describe the item's condition, accessories included, etc..."
              value={itemDescription}
              onChange={(e) => setItemDescription(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-semibold text-tc-brand-ink">Pickup Location Type</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                className={classNames(
                  'flex min-h-11 items-center justify-center gap-2 rounded-tc-md border px-3 py-2 text-sm font-semibold transition',
                  locationType === 'address'
                    ? 'border-tc-brand-deep bg-tc-brand-deep text-white'
                    : 'border-tc-brand-control bg-white text-tc-brand-deep hover:bg-tc-brand-soft',
                )}
                onClick={() => setLocationType('address')}
              >
                <span>My Address</span>
                <span className={classNames(
                  'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                  locationType === 'address' ? 'bg-tc-brand-mint text-tc-brand-onMint' : 'bg-tc-brand-mintSoft text-tc-brand-onMint',
                )}>
                  Exchange
                </span>
              </button>
              <button
                className={classNames(
                  'flex min-h-11 items-center justify-center gap-2 rounded-tc-md border px-3 py-2 text-sm font-semibold transition',
                  locationType === 'shop'
                    ? 'border-tc-brand-deep bg-tc-brand-deep text-white'
                    : 'border-tc-brand-control bg-white text-tc-brand-deep hover:bg-tc-brand-soft',
                )}
                onClick={() => setLocationType('shop')}
              >
                <span>Partner Shop</span>
                <span className={classNames(
                  'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                  locationType === 'shop' ? 'bg-tc-brand-mint text-tc-brand-onMint' : 'bg-tc-brand-mintSoft text-tc-brand-onMint',
                )}>
                  Donor
                </span>
              </button>
            </div>
          </div>

          {locationType === 'address' ? (
            <div className="space-y-2 rounded-tc-md bg-tc-brand-soft p-4">
              <label htmlFor="list-item-address" className="text-sm font-semibold text-tc-brand-ink">Pickup Address Line</label>
              <input
                id="list-item-address"
                type="text"
                className={inputClassName}
                placeholder="e.g., 50 Abbey Road"
                value={pickupAddressLine}
                onChange={(event) => setPickupAddressLine(event.target.value)}
              />
              <label htmlFor="list-item-postcode" className="text-sm font-semibold text-tc-brand-ink">Your postcode</label>
              <input
                id="list-item-postcode"
                type="text"
                autoComplete="postal-code"
                className={inputClassName}
                value={pickupPostcodeInput ?? savedPostcode ?? user?.postcode ?? ''}
                onChange={(event) => {
                  setPickupPostcodeInput(event.target.value);
                  setPostcodeError(null);
                }}
                placeholder="e.g., E16 2RD"
                aria-invalid={postcodeError ? true : undefined}
                aria-describedby={postcodeError ? 'list-item-postcode-error' : undefined}
              />
              {postcodeError ? (
                <p id="list-item-postcode-error" role="alert" className="text-sm text-tc-brand-danger">{postcodeError}</p>
              ) : null}
            </div>
          ) : (
            <div className="space-y-3 rounded-tc-md bg-tc-brand-soft p-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-tc-brand-muted" size={18} />
                <input
                  type="text"
                  readOnly
                  value={selectedShop ? `${selectedShop.name} (${selectedShop.postcode})` : ''}
                  className={classNames(inputClassName, 'pl-10')}
                  placeholder="Search and select a shop"
                />
              </div>

              <div className="space-y-3 rounded-tc-md border border-tc-brand-line bg-white p-3">
                <div className="relative">
                  <input
                    type="text"
                    value={shopSearchQuery}
                    onChange={(event) => setShopSearchQuery(event.target.value)}
                    className={classNames(inputClassName)}
                    placeholder="Search by name or postcode"
                  />
                </div>

                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {isLoadingShops ? (
                    <p className="rounded-tc-md border border-dashed border-tc-brand-control px-3 py-3 text-sm text-tc-brand-body">
                      Loading nearby partner shops...
                    </p>
                  ) : null}
                  {!isLoadingShops && shopsError ? (
                    <p className="rounded-tc-md border border-tc-brand-dangerLine bg-tc-brand-dangerSoft px-4 py-3 text-sm text-tc-brand-danger">
                      {shopsError}
                    </p>
                  ) : null}
                  {!isLoadingShops && !shopsError && filteredShops.length === 0 ? (
                    <p className="rounded-tc-md border border-dashed border-tc-brand-control px-3 py-3 text-sm text-tc-brand-body">
                      No shops found matching your search.
                    </p>
                  ) : null}
                  {!isLoadingShops && !shopsError
                    ? filteredShops.map((shop) => {
                      const isSelected = selectedShopId === shop.id;
                      return (
                        <button
                          key={shop.id}
                          type="button"
                          className={classNames(
                            'w-full rounded-tc-md border px-3 py-3 text-left transition',
                            isSelected
                              ? 'border-tc-brand-mintLine bg-tc-brand-mintSoft'
                              : 'border-tc-brand-line bg-white hover:border-tc-brand-control',
                          )}
                          onClick={() => setSelectedShopId(shop.id)}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-tc-brand-ink">{shop.name}</p>
                              <p className="text-[13px] leading-5 text-tc-brand-body">{shop.address}</p>
                            </div>
                            <span className="shrink-0 rounded-full bg-tc-brand-soft px-2.5 py-1 text-xs font-semibold text-tc-brand-body">
                              {shop.postcode}
                            </span>
                          </div>
                        </button>
                      );
                    })
                    : null}
                </div>
              </div>
            </div>
          )}

          {submitError ? <p className="rounded-tc-md border border-tc-brand-dangerLine bg-tc-brand-dangerSoft px-4 py-3 text-sm text-tc-brand-danger">{submitError}</p> : null}

          <div className="rounded-tc-md border border-tc-brand-mintLine bg-tc-brand-mintSoft p-4">
            <h3 className="text-sm font-semibold text-tc-brand-ink">Keep useful items in use</h3>
            <p className="mt-1 text-sm text-tc-brand-body">
              Clear photos and an accurate description help the next owner decide whether the item is right for them.
            </p>
          </div>
        </div>

        <footer className="flex justify-end gap-3 border-t border-tc-brand-line px-6 pb-6 pt-4">
          <Button variant="secondary" onClick={handleClose} disabled={isSubmitting}>Cancel</Button>
          <Button variant="primary" onClick={() => { void handleListAction(); }} disabled={isSubmitting || hasUploadingPhotos}>
            <Plus size={18} />
            {isSubmitting ? 'Listing...' : hasUploadingPhotos ? 'Uploading images...' : 'List Item'}
          </Button>
        </footer>
      </div>
    </Modal>
  );
};
