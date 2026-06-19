import QuizPlayer from "@/components/quiz/QuizPlayer";

export const dynamic = "force-dynamic";

/**
 * Hosted quiz page. Works as a standalone landing page AND as the iframe target
 * for the embed widget. Query params:
 *   ?shop=<domain>  which store (defaults to demo shop in DEV_MODE)
 *   ?embed=1        rendered inside the storefront widget iframe
 *   ?preview=1      allow unpublished quizzes (admin preview)
 */
export default function QuizPage({
  params,
  searchParams,
}: {
  params: { handle: string };
  searchParams: { shop?: string; embed?: string; preview?: string };
}) {
  const embed = searchParams.embed === "1";
  return (
    <main
      className={embed ? "min-h-0" : "min-h-screen bg-gray-50"}
      style={embed ? { background: "transparent" } : undefined}
    >
      <QuizPlayer
        handle={params.handle}
        shop={searchParams.shop}
        embed={embed}
        preview={searchParams.preview === "1"}
      />
    </main>
  );
}
