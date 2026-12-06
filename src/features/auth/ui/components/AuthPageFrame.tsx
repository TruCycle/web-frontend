import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { usePageMeta } from '@/shared/hooks/usePageMeta'
import logoSrc from '@/assets/logo.svg'
import checkIconSrc from '@/assets/icons/check.svg'
import { classNames } from '@/shared/utils/classNames'

const defaultBenefits = [
  'Free forever',
  'No hidden fees',
  'Easy to get started',
]

interface AuthShowcaseProps {
  readonly titlePrefix?: string
  readonly titleAccent?: string
  readonly benefits?: readonly string[]
}

interface AuthPageFrameProps {
  readonly formTitle: string
  readonly formDescription: string
  readonly children: ReactNode
  readonly footer?: ReactNode
  readonly className?: string
  readonly showcase?: AuthShowcaseProps
}

function AuthShowcasePanel({
  titlePrefix = "Join London's",
  titleAccent = 'circular economy.',
  benefits = defaultBenefits,
}: AuthShowcaseProps) {
  return (
    <aside className="flex h-full basis-[50%] flex-col justify-between gap-7 rounded-[25px] bg-tc-auth-hero px-[6rem] py-8 text-tc-auth-heroText max-[900px]:hidden">
      <div className="inline-flex w-fit items-center gap-2.5">
        <img
          alt=""
          aria-hidden
          className="h-[2.1rem] w-[2.1rem] shrink-0"
          src={logoSrc}
        />
        <span className="text-[1.8rem] font-bold text-tc-auth-heroBrand max-sm:text-2xl">
          TruCycle
        </span>
      </div>

      <section className="my-auto flex flex-col gap-8">
        <h2 className="m-0 text-[clamp(2rem,4vw,3.2rem)] leading-[1.1] tracking-[-0.02em] text-tc-auth-heroTitle">
          {titlePrefix}
          <br />
          <span className="font-bold tracking-[0.01em] text-tc-auth-heroAccent">
            {titleAccent}
          </span>
        </h2>
        <ul className="grid list-none gap-[0.65rem] p-0">
          {benefits.map((benefit) => (
            <li
              key={benefit}
              className="inline-flex items-center gap-[0.55rem] text-base text-tc-auth-quote"
            >
              <img alt="" aria-hidden className="h-[1.02rem] w-[1.02rem] shrink-0" src={checkIconSrc} />
              {benefit}
            </li>
          ))}
        </ul>

      </section>

    </aside>
  )
}

export function AuthPageFrame({
  formTitle,
  formDescription,
  children,
  footer,
  className,
  showcase,
}: AuthPageFrameProps) {
  const { pathname } = useLocation()
  const routeTitle = pathname === '/signup' ? 'Create an account' : pathname === '/reset-password' ? 'Reset your password' : pathname === '/auth/verify-email' ? 'Verify your email' : 'Sign in'
  usePageMeta({ title: `${routeTitle} — TruCycle`, description: 'Access your TruCycle account securely.', canonicalPath: pathname, noIndex: true })
  return (
    <main
      className={classNames(
        'flex h-screen overflow-hidden bg-tc-auth-page p-3 max-[900px]:p-0',
        className,
      )}
    >
      <div className="flex h-full w-full overflow-hidden bg-tc-auth-panel">
        <AuthShowcasePanel
          titlePrefix={showcase?.titlePrefix}
          titleAccent={showcase?.titleAccent}
          benefits={showcase?.benefits}
        />

        <section className="flex h-full basis-[50%] flex-col overflow-y-auto px-[6rem] py-[5rem] max-[900px]:basis-full max-[900px]:px-[3rem] max-[900px]:pb-[3rem] max-[900px]:pt-[2.4rem] max-sm:px-[2rem] max-sm:pb-8 max-sm:pt-[3rem]">
          <Link aria-label="TruCycle home" className="mb-4 inline-flex min-h-11 min-w-11 shrink-0 items-center gap-2.5 self-start font-semibold text-tc-auth-formTitle no-underline min-[901px]:hidden" to="/">
            <img alt="" className="h-8 w-8" src={logoSrc} />
            <span>TruCycle</span>
          </Link>
          <h1 className="m-0 font-medium text-[clamp(1.7rem,2.4vw,2rem)] text-tc-auth-formTitle">
            {formTitle}
          </h1>
          <p className="mt-[0.55rem] text-tc-auth-formText">{formDescription}</p>
          {children}
          {footer}
        </section>
      </div>
    </main>
  )
}

export const authFieldClassName = 'grid gap-2'
export const authLabelClassName = 'text-tc-auth-label'
export const authInputClassName =
  'h-12 w-full rounded-[0.55rem] border border-tc-auth-inputBorder px-[0.95rem] pr-14 text-[0.95rem] text-tc-app-text transition placeholder:text-tc-auth-inputPlaceholder focus:border-tc-auth-inputFocus focus:outline-none focus:ring-4 focus:ring-tc-auth-inputFocusRing'
export const authPasswordToggleClassName =
  'absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-transparent p-0 text-tc-auth-icon focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tc-auth-inputFocus'
export const authPrimaryButtonClassName =
  'inline-flex h-[3.05rem] items-center justify-center gap-2 rounded-[0.55rem] border-0 bg-tc-auth-submit px-4 text-lg font-bold text-tc-auth-submitText transition hover:-translate-y-px hover:brightness-95 focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-tc-auth-submitFocus disabled:cursor-not-allowed disabled:opacity-70 max-sm:text-xl'
export const authInlineMetaClassName =
  'text-[0.92rem] text-tc-auth-row'
export const authFooterCopyClassName = 'mt-[1rem] text-center text-tc-auth-muted'
export const authFooterLinkClassName =
  'inline-flex min-h-11 min-w-11 items-center justify-center font-semibold text-tc-auth-link no-underline hover:underline'
export const authLoadingSpinnerClassName =
  'inline-block h-[1.1rem] w-[1.1rem] animate-spin rounded-full border-2 border-tc-auth-submitText/20 border-t-tc-auth-submitText'
