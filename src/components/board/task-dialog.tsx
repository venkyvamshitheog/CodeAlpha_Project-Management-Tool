import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { commentsQuery, PRIORITIES, STATUSES, type Member, type Task } from "@/lib/board";

type Props = { task: Task; members: Member[]; currentUserId: string; onClose: () => void };

const UNASSIGNED = "unassigned";

export function TaskDialog({ task, members, currentUserId, onClose }: Props) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [comment, setComment] = useState("");
  const { data: comments = [], isPending: commentsLoading } = useQuery(commentsQuery(task.id));
  const tasksKey = ["tasks", task.project_id];

  const update = useMutation({
    mutationFn: async (patch: TablesUpdate<"tasks">) => {
      const { error } = await supabase.from("tasks").update(patch).eq("id", task.id);
      if (error) throw error;
    },
    onMutate: (patch) => {
      queryClient.setQueryData<Task[]>(tasksKey, (old) => old?.map((t) => (t.id === task.id ? { ...t, ...patch } as Task : t)));
    },
    onError: () => toast.error("That change couldn't be saved."),
    onSettled: () => queryClient.invalidateQueries({ queryKey: tasksKey }),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("tasks").delete().eq("id", task.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      onClose();
      await queryClient.invalidateQueries({ queryKey: tasksKey });
    },
    onError: () => toast.error("The task couldn't be deleted."),
  });

  const addComment = useMutation({
    mutationFn: async (body: string) => {
      const { error } = await supabase
        .from("comments")
        .insert({ task_id: task.id, project_id: task.project_id, author_id: currentUserId, body });
      if (error) throw error;
    },
    onSuccess: () => {
      setComment("");
      return queryClient.invalidateQueries({ queryKey: ["comments", task.id] });
    },
    onError: () => toast.error("Your comment couldn't be posted."),
  });

  const deleteComment = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("comments").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["comments", task.id] }),
  });

  function saveTitle() {
    const value = title.trim();
    if (!value) setTitle(task.title);
    else if (value !== task.title) update.mutate({ title: value });
  }

  function handleComment(e: FormEvent) {
    e.preventDefault();
    const body = comment.trim();
    if (body) addComment.mutate(body);
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="sr-only">Task details</DialogTitle>
          <DialogDescription className="sr-only">Edit the task, assign it and discuss it.</DialogDescription>
          <Input
            aria-label="Task title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={saveTitle}
            maxLength={140}
            className="mr-8 h-auto border-transparent px-2 py-1 font-display !text-xl font-bold shadow-none hover:border-input"
          />
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="task-status">Status</Label>
            <Select value={task.status} onValueChange={(status) => update.mutate({ status })}>
              <SelectTrigger id="task-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUSES.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="task-assignee">Assigned to</Label>
            <Select
              value={task.assignee_id ?? UNASSIGNED}
              onValueChange={(value) => update.mutate({ assignee_id: value === UNASSIGNED ? null : value })}
            >
              <SelectTrigger id="task-assignee">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={UNASSIGNED}>No one yet</SelectItem>
                {members.map((m) => (
                  <SelectItem key={m.user_id} value={m.user_id}>
                    {m.name}
                    {m.user_id === currentUserId ? " (you)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="task-priority">Priority</Label>
            <Select value={task.priority} onValueChange={(priority) => update.mutate({ priority })}>
              <SelectTrigger id="task-priority">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRIORITIES.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="task-due">Due date</Label>
            <Input
              id="task-due"
              type="date"
              value={task.due_date ?? ""}
              onChange={(e) => update.mutate({ due_date: e.target.value || null })}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="task-description">Description</Label>
          <Textarea
            id="task-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={() => description !== task.description && update.mutate({ description })}
            placeholder="Add more detail…"
            rows={3}
            maxLength={4000}
          />
        </div>

        <section aria-label="Comments" className="space-y-3">
          <h3 className="text-base font-bold">Comments</h3>
          {commentsLoading ? (
            <p className="text-sm text-muted-foreground">Loading comments…</p>
          ) : comments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No comments yet. Start the conversation.</p>
          ) : (
            <ul className="space-y-3">
              {comments.map((c) => {
                const author = members.find((m) => m.user_id === c.author_id);
                const name = author?.name ?? "Former member";
                return (
                  <li key={c.id} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                    <UserAvatar name={name} avatarUrl={author?.avatarUrl ?? null} />
                    <div className="min-w-0 rounded-xl bg-muted px-3 py-2">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="truncate font-semibold text-foreground">{name}</span>
                        <span className="shrink-0">{formatDistanceToNow(new Date(c.created_at), { addSuffix: true })}</span>
                        {c.author_id === currentUserId && (
                          <button
                            type="button"
                            aria-label="Delete comment"
                            className="ml-auto shrink-0 rounded p-1 hover:bg-background hover:text-destructive"
                            onClick={() => deleteComment.mutate(c.id)}
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="mt-0.5 text-sm break-words whitespace-pre-wrap">{c.body}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <form onSubmit={handleComment} className="flex items-end gap-2">
            <Textarea
              aria-label="Write a comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Write a comment…"
              rows={2}
              maxLength={2000}
            />
            <Button type="submit" size="icon" aria-label="Post comment" disabled={addComment.isPending || !comment.trim()}>
              <Send />
            </Button>
          </form>
        </section>

        <div className="flex justify-end border-t pt-4">
          <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => remove.mutate()}>
            <Trash2 /> Delete task
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
