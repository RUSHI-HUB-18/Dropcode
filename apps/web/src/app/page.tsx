import Link from 'next/link';

const EXAMPLE_CODE = 'DC-7K4M-92QX-4B8P-N3TW';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-light-background text-light-on-surface">
      <header className="sticky top-0 z-20 border-b border-light-outline-variant bg-light-surface-container-lowest/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-light-primary text-sm font-bold text-light-on-primary">
              DC
            </span>
            <span className="font-display text-xl font-bold tracking-tight">DropCode</span>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-light-on-surface-variant md:flex">
            <a href="#features" className="transition hover:text-light-primary">
              Features
            </a>
            <a href="#storage" className="transition hover:text-light-primary">
              Storage
            </a>
            <a href="#receive" className="transition hover:text-light-primary">
              Receive
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="#receive"
              className="rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-4 py-2 text-sm font-semibold text-light-on-surface transition hover:border-light-primary hover:text-light-primary"
            >
              Enter code
            </Link>
            <Link
              href="#upload"
              className="rounded-lg bg-light-primary px-4 py-2 text-sm font-semibold text-light-on-primary transition hover:bg-light-primary-container"
            >
              Upload files
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-20 pt-14 md:pt-20">
        <section className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-light-on-surface md:text-5xl">
              Share files securely with a private access code.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-light-on-surface-variant md:text-lg">
              Send up to <strong>5 GB</strong> (up to 250 files) using your own{' '}
              <strong>Google Drive</strong> or DropCode-owned private{' '}
              <strong>Cloudflare R2</strong> storage. Transfers expire automatically after{' '}
              <strong>24 hours</strong>, with optional numeric PIN protection and receiver limits.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="#upload"
                id="hero-upload-btn"
                className="inline-flex items-center justify-center rounded-lg bg-light-primary px-6 py-3 text-sm font-semibold text-light-on-primary shadow-sm transition hover:bg-light-primary-container"
              >
                Sign in with Google &amp; upload
              </Link>
              <Link
                href="#receive"
                id="hero-receive-btn"
                className="inline-flex items-center justify-center rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-6 py-3 text-sm font-semibold text-light-on-surface transition hover:border-light-primary hover:text-light-primary"
              >
                Receive with code
              </Link>
            </div>

            <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-light-outline-variant pt-6 text-sm">
              <div>
                <dt className="text-light-on-surface-variant">Max transfer</dt>
                <dd className="mt-1 font-display text-lg font-bold">5 GB</dd>
              </div>
              <div>
                <dt className="text-light-on-surface-variant">Default expiry</dt>
                <dd className="mt-1 font-display text-lg font-bold">24 hours</dd>
              </div>
              <div>
                <dt className="text-light-on-surface-variant">Access code</dt>
                <dd className="mt-1 font-display text-lg font-bold">80-bit</dd>
              </div>
            </dl>
          </div>

          <div className="space-y-4 lg:col-span-6">
            <div
              id="upload"
              className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-6 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">Send a transfer</h2>
                <span className="rounded-full bg-light-primary-tint px-3 py-1 text-xs font-semibold text-light-on-primary-tint">
                  Up to 5 GB · 250 files
                </span>
              </div>
              <p className="mt-2 text-sm text-light-on-surface-variant">
                Choose Google Drive (<code className="font-mono text-xs">drive.file</code>) or
                DropCode private R2, set 1–5 receivers or No limit, and optionally add a 4–8 digit
                numeric PIN.
              </p>
              <div className="mt-5 rounded-xl border border-dashed border-light-outline-variant bg-light-surface-container-low p-6 text-center">
                <p className="text-sm font-semibold text-light-on-surface">
                  Direct resumable &amp; multipart uploads (16 MiB chunks)
                </p>
                <p className="mt-1 text-xs text-light-on-surface-variant">
                  Google Sign-In &amp; storage setup are wired in Phase 2–3.
                </p>
              </div>
            </div>

            <div
              id="receive"
              className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-6 shadow-sm"
            >
              <h2 className="font-display text-lg font-bold">Receive files</h2>
              <p className="mt-1 text-sm text-light-on-surface-variant">
                No account needed. Enter the 16-character access code shared by the sender.
              </p>
              <form className="mt-4 flex flex-col gap-3 sm:flex-row">
                <input
                  id="access-code-input"
                  type="text"
                  placeholder={EXAMPLE_CODE}
                  aria-label="DropCode access code"
                  className="flex-1 rounded-lg border border-light-outline-variant bg-light-background px-4 py-2.5 font-mono text-sm uppercase tracking-wider text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/20"
                />
                <button
                  type="button"
                  id="find-files-btn"
                  className="rounded-lg bg-light-secondary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-light-secondary-container"
                >
                  Find files
                </button>
              </form>
            </div>
          </div>
        </section>

        <section id="features" className="mt-20 grid gap-6 md:grid-cols-3">
          <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-6">
            <h3 className="font-display text-lg font-bold">Private by design</h3>
            <p className="mt-2 text-sm leading-relaxed text-light-on-surface-variant">
              80-bit Crockford Base32 access codes are HMAC-hashed for lookup and encrypted for
              sender history. No public Drive or R2 links are ever created.
            </p>
          </div>
          <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-6">
            <h3 className="font-display text-lg font-bold">Atomic receiver limits</h3>
            <p className="mt-2 text-sm leading-relaxed text-light-on-surface-variant">
              Allow 1–5 receivers or No limit with daily abuse caps. Slots stay active for at least
              2 hours and count only after full transfer completion.
            </p>
          </div>
          <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-6">
            <h3 className="font-display text-lg font-bold">Automatic permanent cleanup</h3>
            <p className="mt-2 text-sm leading-relaxed text-light-on-surface-variant">
              Transfers expire 24 hours after upload, drafts expire after 6 hours, and revoking
              immediately cuts off streams and permanently deletes provider files.
            </p>
          </div>
        </section>

        <section id="storage" className="mt-16 grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">Google Drive</h3>
              <span className="rounded-full bg-light-surface-container px-3 py-1 text-xs font-semibold text-light-on-surface-variant">
                drive.file scope
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-light-on-surface-variant">
              Connect your own Google Drive separately from sign-in. Files are saved to{' '}
              <code className="font-mono text-xs">/DropCode Transfers</code> and permanently deleted
              (bypassing Trash) on expiry or revocation.
            </p>
          </div>

          <div className="rounded-2xl border border-light-outline-variant bg-light-surface-container-lowest p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">Cloudflare R2 (DropCode-owned)</h3>
              <span className="rounded-full bg-success-container px-3 py-1 text-xs font-semibold text-on-success-container">
                Zero egress
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-light-on-surface-variant">
              Shared private bucket managed by DropCode with no personal R2 keys required. Guarded
              by an 8.5 GB global free-tier cap and delivered via signed Cloudflare Worker tokens.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-light-outline-variant py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-6 text-xs text-light-on-surface-variant sm:flex-row">
          <span>DropCode V1 — $0/month architecture foundation</span>
          <span className="font-mono">Phase 2 monorepo scaffold</span>
        </div>
      </footer>
    </div>
  );
}
