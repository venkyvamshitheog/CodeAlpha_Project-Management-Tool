import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/user-avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import type { Member } from "@/lib/board";

type Props = { projectId: string; members: Member[]; isOwner: boolean; currentUserId: string };

export function TeamDialog({ projectId, members, isOwner, currentUserId }: Props) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["members", projectId] }),
      queryClient.invalidateQueries({ queryKey: ["tasks", projectId] }),
      queryClient.invalidateQueries({ queryKey: ["projects"] }),
    ]);

  const add = useMutation({
    mutationFn: async (value: string) => {
      const { error } = await supabase.rpc("add_project_member", { p_project_id: projectId, p_email: value });
      if (error) throw error;
    },
    onSuccess: async () => {
      setEmail("");
      toast.success("Added to the project.");
      await refresh();
    },
    onError: (err) => toast.error(err.message || "That person couldn't be added."),
  });

  const remove = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase
        .from("project_members")
        .delete()
        .eq("project_id", projectId)
        .eq("user_id", userId);
      if (error) throw error;
      return userId;
    },
    onSuccess: async (userId) => {
      if (userId === currentUserId) {
        await queryClient.invalidateQueries({ queryKey: ["projects"] });
        await navigate({ to: "/projects" });
        return;
      }
      await refresh();
    },
    onError: () => toast.error("That change couldn't be saved."),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const value = email.trim();
    if (value) add.mutate(value);
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" aria-label={`Team, ${members.length} members`}>
          <span className="flex -space-x-2">
            {members.slice(0, 4).map((m) => (
              <UserAvatar key={m.user_id} name={m.name} avatarUrl={m.avatarUrl} className="size-6" />
            ))}
          </span>
          Team
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Team</DialogTitle>
          <DialogDescription>
            {isOwner
              ? "Add people by the email they signed up with. They need a Taskboard account first."
              : "Everyone working on this project."}
          </DialogDescription>
        </DialogHeader>

        {isOwner && (
          <form onSubmit={handleSubmit} className="flex gap-2">
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="teammate@example.com"
              aria-label="Teammate's email"
              required
            />
            <Button type="submit" disabled={add.isPending} className="shrink-0">
              <UserPlus /> Add
            </Button>
          </form>
        )}

        <ul className="divide-y">
          {members.map((m) => (
            <li key={m.user_id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2.5">
              <UserAvatar name={m.name} avatarUrl={m.avatarUrl} className="size-8" />
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">
                  {m.name}
                  {m.user_id === currentUserId && " (you)"}
                </div>
                <div className="truncate text-xs text-muted-foreground">{m.email}</div>
              </div>
              {m.role === "owner" ? (
                <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground">
                  Owner
                </span>
              ) : isOwner ? (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${m.name}`}
                  onClick={() => remove.mutate(m.user_id)}
                >
                  <X />
                </Button>
              ) : m.user_id === currentUserId ? (
                <Button variant="outline" size="sm" onClick={() => remove.mutate(m.user_id)}>
                  Leave
                </Button>
              ) : (
                <span />
              )}
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
