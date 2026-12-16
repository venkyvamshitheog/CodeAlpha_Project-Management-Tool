import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { ListChecks, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { projectsQuery } from "@/lib/board";

export const Route = createFileRoute("/_authenticated/projects/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(projectsQuery()),
  head: () => ({
    meta: [
      { title: "Your projects — Taskboard" },
      { name: "description", content: "All the projects you own or belong to." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Your projects — Taskboard" },
      { property: "og:description", content: "All the projects you own or belong to." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProjectsPage,
  errorComponent: ProjectsError,
  notFoundComponent: () => <p className="p-8 text-center text-muted-foreground">Page not found.</p>,
});

function ProjectsError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="p-10 text-center">
      <p className="text-muted-foreground">Your projects couldn't be loaded.</p>
      <Button
        className="mt-4"
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Try again
      </Button>
    </div>
  );
}

function ProjectsPage() {
  const { data: projects } = useSuspenseQuery(projectsQuery());
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const navigate = Route.useNavigate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase
        .from("projects")
        .insert({ name: name.trim(), description: description.trim(), owner_id: user.id })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },
    onSuccess: async (id) => {
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      setOpen(false);
      setName("");
      setDescription("");
      await navigate({ to: "/projects/$projectId", params: { projectId: id } });
    },
    onError: () => toast.error("The project couldn't be created. Please try again."),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (name.trim()) create.mutate();
  }

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
      <div className="mb-6 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold">Your projects</h1>
          <p className="text-sm text-muted-foreground">Projects you own or were added to.</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="shrink-0">
              <Plus /> New project
            </Button>
          </DialogTrigger>
          <DialogContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <DialogHeader>
                <DialogTitle>New project</DialogTitle>
              </DialogHeader>
              <div className="space-y-1.5">
                <Label htmlFor="project-name">Project name</Label>
                <Input
                  id="project-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  maxLength={80}
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="project-description">Description (optional)</Label>
                <Textarea
                  id="project-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={300}
                  rows={3}
                />
              </div>
              <DialogFooter>
                <Button type="submit" disabled={create.isPending || !name.trim()}>
                  Create project
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card p-12 text-center">
          <h2 className="text-xl font-bold">No projects yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            Create your first project, then add teammates and start filling the board with tasks.
          </p>
          <Button className="mt-5" onClick={() => setOpen(true)}>
            <Plus /> Create a project
          </Button>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <li key={p.id}>
              <Link
                to="/projects/$projectId"
                params={{ projectId: p.id }}
                className="flex h-full flex-col rounded-2xl border bg-card p-5 shadow-card transition-transform hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden"
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="min-w-0 truncate text-xl font-bold">{p.name}</h2>
                  {p.owner_id === user.id && (
                    <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground">
                      Owner
                    </span>
                  )}
                </div>
                <p className="mt-1 line-clamp-2 flex-1 text-sm text-muted-foreground">
                  {p.description || "No description"}
                </p>
                <div className="mt-4 flex gap-4 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <ListChecks className="size-3.5" /> {p.taskCount} {p.taskCount === 1 ? "task" : "tasks"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3.5" /> {p.memberCount} {p.memberCount === 1 ? "member" : "members"}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
