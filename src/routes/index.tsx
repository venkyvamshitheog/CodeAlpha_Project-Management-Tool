import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, MessageSquare, Users, Zap } from "lucide-react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Taskboard — plan projects together" },
      {
        name: "description",
        content:
          "Create group projects, assign tasks on a shared board and discuss each card with your team, with live updates.",
      },
      { property: "og:title", content: "Taskboard — plan projects together" },
      {
        property: "og:description",
        content: "A shared project board with task cards, assignments, comments and live updates.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const features = [
  { icon: Users, title: "Group projects", text: "Start a project and bring teammates in by email." },
  { icon: CheckCircle2, title: "Assign tasks", text: "Give every card an owner, a priority and a due date." },
  { icon: MessageSquare, title: "Talk on the card", text: "Comment inside each task so context stays with the work." },
  { icon: Zap, title: "Live updates", text: "Moves, comments and notifications appear for everyone instantly." },
];

const preview = [
  { label: "To do", dot: "bg-status-todo", cards: ["Write project brief", "Collect design references"] },
  { label: "In progress", dot: "bg-status-progress", cards: ["Build sign-in screen"] },
  { label: "Review", dot: "bg-status-review", cards: ["Board layout"] },
  { label: "Done", dot: "bg-status-done", cards: ["Set up the team", "Pick a name"] },
];

function Index() {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <Button asChild variant="outline">
          <Link to="/auth">Sign in</Link>
        </Button>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-20">
        <section className="py-12 text-center sm:py-20">
          <p className="mx-auto mb-5 inline-block rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
            Project boards for small teams
          </p>
          <h1 className="mx-auto max-w-3xl text-4xl font-bold text-balance sm:text-6xl">
            Every task, every teammate, on one board.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-muted-foreground">
            Create a project, split the work into cards, assign them and keep the conversation right where the work
            happens.
          </p>
          <div className="mt-8 flex justify-center gap-3">
            <Button asChild size="lg">
              <Link to="/auth">Get started free</Link>
            </Button>
          </div>
        </section>

        <section aria-label="Board preview" className="rounded-2xl border bg-card p-4 shadow-card sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {preview.map((col) => (
              <div key={col.label} className="rounded-xl bg-muted p-3">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                  <span className={`size-2.5 rounded-full ${col.dot}`} />
                  {col.label}
                </div>
                <div className="space-y-2">
                  {col.cards.map((card) => (
                    <div key={card} className="rounded-lg border bg-card p-3 text-sm shadow-card">
                      {card}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <div key={f.title}>
              <f.icon className="mb-3 size-6 text-primary" aria-hidden="true" />
              <h2 className="text-lg font-bold">{f.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
