import React from 'react';
import { Modal } from './Modal';

interface ItemDetails {
    title: string;
    description?: string | null;
    image?: string;
    status: string;
    category: string;
    condition?: string;
    location?: string;
}

interface ItemDetailsDialogProps {
    isOpen: boolean;
    onClose: () => void;
    item: ItemDetails | null;
}

export const ItemDetailsDialog: React.FC<ItemDetailsDialogProps> = ({ isOpen, onClose, item }) => {
    if (!item) return null;

    const statusClass = item.status.toLowerCase() === 'claimed'
        ? 'bg-amber-100 text-amber-700'
        : item.status.toLowerCase() === 'completed'
            ? 'bg-emerald-100 text-emerald-700'
            : 'bg-sky-100 text-sky-700';

    return (
        <Modal isOpen={isOpen} onClose={onClose} position="right">
            <div className="flex h-full flex-col gap-4 p-6">
                <div className="space-y-1">
                    <div>
                        <h2 className="text-xl font-bold text-slate-900">{item.title}</h2>
                        <p className="text-sm text-slate-500">View and manage your item details</p>
                    </div>
                    <span className={`inline-flex w-fit rounded-full px-3 py-1 text-xs font-semibold ${statusClass}`}>
                        {item.status}
                    </span>
                </div>

                <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                    {item.image ? (
                        <img src={item.image} alt={item.title} className="h-56 w-full object-cover" />
                    ) : (
                        <div className="flex h-56 w-full items-center justify-center text-sm text-slate-500">
                            No image available
                        </div>
                    )}
                </div>

                {item.description?.trim() ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-4">
                        <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500">DESCRIPTION</h3>
                        <p className="whitespace-pre-line break-words text-sm text-slate-800">{item.description.trim()}</p>
                    </div>
                ) : null}

                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                        <h3 className="mb-3 text-xs font-semibold tracking-wide text-slate-500">ITEM OVERVIEW</h3>
                    <div className="space-y-3">
                        <div className="flex items-start justify-between gap-4 text-sm">
                            <span className="text-slate-500">Category:</span>
                            <span className="text-right font-semibold text-slate-800">{item.category}</span>
                        </div>
                        <div className="flex items-start justify-between gap-4 text-sm">
                            <span className="text-slate-500">Condition:</span>
                            <span className="text-right font-semibold text-slate-800">{item.condition?.trim() || 'Not provided'}</span>
                        </div>
                        <div className="flex items-start justify-between gap-4 text-sm">
                            <span className="text-slate-500">Location:</span>
                            <span className="text-right font-semibold text-slate-800">{item.location?.trim() || 'Location unavailable'}</span>
                        </div>
                    </div>
                </div>
            </div>
        </Modal>
    );
};
