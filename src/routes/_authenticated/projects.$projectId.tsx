import { createFileRoute, Link, notFound, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type DragEvent, type FormEvent } from "react";
import { format } from "date-fns";
import { ArrowLeft, CalendarDays, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { TaskDialog } from "@/components/board/task-dialog";
import { TeamDialog } from "@/components/board/team-dialog";
import { UserAvatar } from "@/components/user-avatar";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useProjectRealtime } from "@/hooks/use-project-realtime";
import { supabase } from "@/integrations/supabase/client";
import {
  groupByStatus,
  membersQuery,
  PRIORITIES,
  projectQuery,
  STATUSES,
  tasksQuery,
  type Member,
  type Task,
} from "@/lib/board";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/projects/$projectId")({
  validateSearch: (s: Record<string, unknown>): { task?: string } => {
    const task = s["task"];
    return typeof task === "string" && task ? { task } : {};
  },
  loader: async ({ context, params }) => {
    const project = await context.queryClient.ensureQueryData(projectQuery(params.projectId));
    if (!project) throw notFound();
    await Promise.all([
      context.queryClient.ensureQueryData(membersQuery(params.projectId)),
      context.queryClient.ensureQueryData(tasksQuery(params.projectId)),
    ]);
    return { name: project.name };
  },
  head: ({ loaderData }) => {
    const title = loaderData ? `${loaderData.name} — Taskboard` : "Project — Taskboard";
    return {
      meta: [
        { title },
        { name: "description", content: "Project board with tasks, assignments and comments." },
        { name: "robots", content: "noindex" },
        { property: "og:title", content: title },
        { property: "og:description", content: "Project board with tasks, assignments and comments." },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: BoardPage,
  errorComponent: BoardError,
  notFoundComponent: BoardMissing,
});

function BoardMissing() {
  return (
    <div className="p-10 text-center">
      <h1 className="text-2xl font-bold">Project not found</h1>
      <p className="mt-1 text-muted-foreground">It may have been deleted, or you're no longer a member.</p>
      <Button asChild className="mt-4">
        <Link to="/projects">Back to projects</Link>
      </Button>
    </div>
  );
}

function BoardError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="p-10 text-center">
      <p className="text-muted-foreground">This board couldn't be loaded.</p>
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

function BoardPage() {
  const { projectId } = Route.useParams();
  const { task: openTaskId } = Route.useSearch();
  const { user } = Route.useRouteContext();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const { data: project } = useSuspenseQuery(projectQuery(projectId));
  const { data: members } = useSuspenseQuery(membersQuery(projectId));
  const { data: tasks } = useSuspenseQuery(tasksQuery(projectId));
  const [dragOver, setDragOver] = useState<string | null>(null);
  useProjectRealtime(projectId);

  const isOwner = project?.owner_id === user.id;
  const groups = groupByStatus(tasks);
  const openTask = tasks.find((t) => t.id === openTaskId);
  const tasksKey = ["tasks", projectId];

  const move = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from("tasks").update({ status, position: Date.now() / 1000 }).eq("id", id);
      if (error) throw error;
    },
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: tasksKey });
      const previous = queryClient.getQueryData<Task[]>(tasksKey);
      queryClient.setQueryData<Task[]>(tasksKey, (old) =>
        old?.map((t) => (t.id === id ? { ...t, status, position: Date.now() / 1000 } : t)),
      );
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(tasksKey, ctx.previous);
      toast.error("The task couldn't be moved.");
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: tasksKey }),
  });

  const removeProject = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("projects").delete().eq("id", projectId);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      await navigate({ to: "/projects" });
    },
    onError: () => toast.error("The project couldn't be deleted."),
  });

  function handleDrop(e: DragEvent, status: string) {
    e.preventDefault();
    setDragOver(null);
    const id = e.dataTransfer.getData("text/plain");
    const task = tasks.find((t) => t.id === id);
    if (task && task.status !== status) move.mutate({ id, status });
  }

  if (!project) return <BoardMissing />;

  return (
    <main className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col px-4 py-6">
      <Link to="/projects" className="mb-3 inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> All projects
      </Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h1 className="text-3xl font-bold break-words">{project.name}</h1>
          {project.description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{project.description}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <TeamDialog projectId={projectId} members={members} isOwner={isOwner} currentUserId={user.id} />
          {isOwner && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Delete project">
                  <Trash2 />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete this project?</AlertDialogTitle>
                  <AlertDialogDescription>
                    All of its tasks and comments will be removed for everyone. This can't be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => removeProject.mutate()}>Delete project</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>

      <div className="-mx-4 flex flex-1 gap-4 overflow-x-auto px-4 pb-4">
        {STATUSES.map((status) => {
          const columnTasks = groups[status.id] ?? [];
          return (
            <section
              key={status.id}
              aria-label={status.label}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(status.id);
              }}
              onDragLeave={() => setDragOver((current) => (current === status.id ? null : current))}
              onDrop={(e) => handleDrop(e, status.id)}
              className={cn(
                "flex w-72 shrink-0 flex-col rounded-2xl p-3 transition-shadow",
                status.tint,
                dragOver === status.id && "ring-3 ring-ring",
              )}
            >
              <h2 className="mb-3 flex items-center gap-2 px-1 font-sans text-sm font-semibold tracking-normal">
                <span className={cn("size-2.5 rounded-full", status.dot)} />
                {status.label}
                <span className="ml-auto text-xs font-normal text-muted-foreground">{columnTasks.length}</span>
              </h2>
              <ul className="flex flex-1 flex-col gap-2">
                {columnTasks.map((task) => (
                  <li key={task.id}>
                    <TaskCard
                      task={task}
                      assignee={members.find((m) => m.user_id === task.assignee_id)}
                      onOpen={() => void navigate({ to: ".", search: { task: task.id } })}
                    />
                  </li>
                ))}
              </ul>
              <AddTask projectId={projectId} status={status.id} label={status.label} userId={user.id} />
            </section>
          );
        })}
      </div>

      {openTask && (
        <TaskDialog
          key={openTask.id}
          task={openTask}
          members={members}
          currentUserId={user.id}
          onClose={() => void navigate({ to: ".", search: {} })}
        />
      )}
    </main>
  );
}

function TaskCard({ task, assignee, onOpen }: { task: Task; assignee: Member | undefined; onOpen: () => void }) {
  const priority = PRIORITIES.find((p) => p.id === task.priority);
  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", task.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={onOpen}
      className="w-full cursor-grab rounded-xl border bg-card p-3 text-left shadow-card transition-transform hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden active:cursor-grabbing"
    >
      <span className="block text-sm font-medium break-words">{task.title}</span>
      <span className="mt-3 flex items-center gap-2">
        {priority && (
          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", priority.badge)}>{priority.label}</span>
        )}
        {task.due_date && (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <CalendarDays className="size-3.5" />
            {format(new Date(`${task.due_date}T00:00:00`), "d MMM")}
          </span>
        )}
        {assignee && <UserAvatar name={assignee.name} avatarUrl={assignee.avatarUrl} className="ml-auto size-6" />}
      </span>
    </button>
  );
}

function AddTask({ projectId, status, label, userId }: { projectId: string; status: string; label: string; userId: string }) {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");

  const add = useMutation({
    mutationFn: async (value: string) => {
      const { error } = await supabase
        .from("tasks")
        .insert({ project_id: projectId, title: value, status, created_by: userId });
      if (error) throw error;
    },
    onSuccess: () => {
      setTitle("");
      return queryClient.invalidateQueries({ queryKey: ["tasks", projectId] });
    },
    onError: () => toast.error("The task couldn't be added."),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const value = title.trim();
    if (value) add.mutate(value);
  }

  if (!adding) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="mt-2 justify-start text-muted-foreground"
        onClick={() => setAdding(true)}
        aria-label={`Add task to ${label}`}
      >
        <Plus /> Add task
      </Button>
    );
  }
  return (
    <form onSubmit={handleSubmit} className="mt-2 space-y-2">
      <Input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="What needs doing?"
        aria-label={`New task title for ${label}`}
        maxLength={140}
        autoFocus
        className="bg-card"
        onKeyDown={(e) => e.key === "Escape" && setAdding(false)}
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={add.isPending || !title.trim()}>
          Add
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
