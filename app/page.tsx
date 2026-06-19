import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-6 text-center">
      <span className="mb-4 inline-flex items-center rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-700">
        Shopify product quizzes
      </span>
      <h1 className="text-4xl font-bold tracking-tight text-gray-900 sm:text-5xl">
        Prodquiz
      </h1>
      <p className="mt-4 max-w-xl text-lg text-gray-600">
        An in-house alternative to Octane AI. Build product recommendation quizzes, capture
        zero-party data into Klaviyo, run A/B tests, and embed it anywhere on your store.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/admin"
          className="rounded-lg bg-brand px-5 py-3 font-semibold text-white shadow-card transition hover:bg-brand-600"
        >
          Open the admin
        </Link>
        <Link
          href="/quiz/find-your-skincare-routine?preview=1"
          className="rounded-lg border border-gray-300 bg-white px-5 py-3 font-semibold text-gray-800 transition hover:bg-gray-50"
        >
          Preview a sample quiz
        </Link>
      </div>
    </main>
  );
}
