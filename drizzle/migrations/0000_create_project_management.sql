CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  display_name text NOT NULL,
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX profiles_email_idx ON public.profiles (lower(email));

CREATE TABLE public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX projects_owner_id_idx ON public.projects (owner_id);

CREATE TABLE public.project_members (
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);
CREATE INDEX project_members_user_idx ON public.project_members (user_id, project_id);

CREATE TABLE public.tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'review', 'done')),
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  position double precision NOT NULL DEFAULT extract(epoch from clock_timestamp()),
  due_date date,
  assignee_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX tasks_project_idx ON public.tasks (project_id, position);
CREATE INDEX tasks_assignee_idx ON public.tasks (assignee_id);
CREATE INDEX tasks_created_by_idx ON public.tasks (created_by);

CREATE TABLE public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  author_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX comments_task_idx ON public.comments (task_id, created_at);
CREATE INDEX comments_project_idx ON public.comments (project_id);
CREATE INDEX comments_author_idx ON public.comments (author_id);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('assigned', 'comment', 'added')),
  message text NOT NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
  task_id uuid REFERENCES public.tasks(id) ON DELETE CASCADE,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON public.notifications (user_id, created_at DESC);
CREATE INDEX notifications_project_idx ON public.notifications (project_id);
CREATE INDEX notifications_task_idx ON public.notifications (task_id);

GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO authenticated;
GRANT SELECT, DELETE ON public.project_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.comments TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.profiles, public.projects, public.project_members, public.tasks, public.comments, public.notifications TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.user_project_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT project_id FROM public.project_members WHERE user_id = auth.uid() $$;
REVOKE EXECUTE ON FUNCTION public.user_project_ids() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.user_project_ids() TO authenticated, service_role;

CREATE POLICY "Read own and teammates profiles" ON public.profiles FOR SELECT TO authenticated
  USING (id = (select auth.uid()) OR id IN (
    SELECT user_id FROM public.project_members WHERE project_id IN (SELECT public.user_project_ids())));
CREATE POLICY "Update own profile" ON public.profiles FOR UPDATE TO authenticated
  USING (id = (select auth.uid())) WITH CHECK (id = (select auth.uid()));

CREATE POLICY "Members read projects" ON public.projects FOR SELECT TO authenticated
  USING (owner_id = (select auth.uid()) OR id IN (SELECT public.user_project_ids()));
CREATE POLICY "Create own projects" ON public.projects FOR INSERT TO authenticated
  WITH CHECK (owner_id = (select auth.uid()));
CREATE POLICY "Owner updates project" ON public.projects FOR UPDATE TO authenticated
  USING (owner_id = (select auth.uid())) WITH CHECK (owner_id = (select auth.uid()));
CREATE POLICY "Owner deletes project" ON public.projects FOR DELETE TO authenticated
  USING (owner_id = (select auth.uid()));

CREATE POLICY "Members read members" ON public.project_members FOR SELECT TO authenticated
  USING (project_id IN (SELECT public.user_project_ids()));
CREATE POLICY "Leave or owner removes" ON public.project_members FOR DELETE TO authenticated
  USING (role <> 'owner' AND (user_id = (select auth.uid())
    OR project_id IN (SELECT id FROM public.projects WHERE owner_id = (select auth.uid()))));

CREATE POLICY "Members read tasks" ON public.tasks FOR SELECT TO authenticated
  USING (project_id IN (SELECT public.user_project_ids()));
CREATE POLICY "Members create tasks" ON public.tasks FOR INSERT TO authenticated
  WITH CHECK (project_id IN (SELECT public.user_project_ids()) AND created_by = (select auth.uid()));
CREATE POLICY "Members update tasks" ON public.tasks FOR UPDATE TO authenticated
  USING (project_id IN (SELECT public.user_project_ids()))
  WITH CHECK (project_id IN (SELECT public.user_project_ids()));
CREATE POLICY "Members delete tasks" ON public.tasks FOR DELETE TO authenticated
  USING (project_id IN (SELECT public.user_project_ids()));

CREATE POLICY "Members read comments" ON public.comments FOR SELECT TO authenticated
  USING (project_id IN (SELECT public.user_project_ids()));
CREATE POLICY "Members write comments" ON public.comments FOR INSERT TO authenticated
  WITH CHECK (project_id IN (SELECT public.user_project_ids()) AND author_id = (select auth.uid()));
CREATE POLICY "Authors delete comments" ON public.comments FOR DELETE TO authenticated
  USING (author_id = (select auth.uid()));

CREATE POLICY "Read own notifications" ON public.notifications FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));
CREATE POLICY "Update own notifications" ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Delete own notifications" ON public.notifications FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()));

-- Profile on signup
CREATE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''), NULLIF(NEW.raw_user_meta_data ->> 'name', ''),
             NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''), 'Member'),
    NEW.raw_user_meta_data ->> 'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Owner becomes a member
CREATE FUNCTION public.add_owner_membership()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.project_members (project_id, user_id, role) VALUES (NEW.id, NEW.owner_id, 'owner');
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.add_owner_membership() FROM public, anon, authenticated;
CREATE TRIGGER projects_add_owner AFTER INSERT ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.add_owner_membership();

-- Task rules: assignee must be a project member; project and creator are fixed
CREATE FUNCTION public.tasks_before_write()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.project_id := OLD.project_id;
    NEW.created_by := OLD.created_by;
    NEW.updated_at := now();
  END IF;
  IF NEW.assignee_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.project_members m WHERE m.project_id = NEW.project_id AND m.user_id = NEW.assignee_id
  ) THEN
    RAISE EXCEPTION 'Tasks can only be assigned to project members';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.tasks_before_write() FROM public, anon, authenticated;
CREATE TRIGGER tasks_before_write BEFORE INSERT OR UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.tasks_before_write();

CREATE FUNCTION public.tasks_notify_assignee()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE actor uuid := auth.uid(); actor_name text;
BEGIN
  IF NEW.assignee_id IS NULL OR NEW.assignee_id = actor THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.assignee_id IS NOT DISTINCT FROM OLD.assignee_id THEN RETURN NEW; END IF;
  SELECT display_name INTO actor_name FROM public.profiles WHERE id = actor;
  INSERT INTO public.notifications (user_id, kind, message, project_id, task_id)
  VALUES (NEW.assignee_id, 'assigned', COALESCE(actor_name, 'Someone') || ' assigned you "' || NEW.title || '"',
          NEW.project_id, NEW.id);
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.tasks_notify_assignee() FROM public, anon, authenticated;
CREATE TRIGGER tasks_notify_assignee AFTER INSERT OR UPDATE OF assignee_id ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.tasks_notify_assignee();

-- Comments: project always follows the task; notify assignee and creator
CREATE FUNCTION public.comments_before_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  SELECT t.project_id INTO NEW.project_id FROM public.tasks t WHERE t.id = NEW.task_id;
  IF NEW.project_id IS NULL THEN RAISE EXCEPTION 'Task not found'; END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.comments_before_insert() FROM public, anon, authenticated;
CREATE TRIGGER comments_before_insert BEFORE INSERT ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.comments_before_insert();

CREATE FUNCTION public.comments_notify()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE t record; actor_name text;
BEGIN
  SELECT id, title, assignee_id, created_by INTO t FROM public.tasks WHERE id = NEW.task_id;
  SELECT display_name INTO actor_name FROM public.profiles WHERE id = NEW.author_id;
  INSERT INTO public.notifications (user_id, kind, message, project_id, task_id)
  SELECT DISTINCT m.user_id, 'comment',
         COALESCE(actor_name, 'Someone') || ' commented on "' || t.title || '"', NEW.project_id, NEW.task_id
  FROM public.project_members m
  WHERE m.project_id = NEW.project_id
    AND m.user_id IN (t.assignee_id, t.created_by)
    AND m.user_id <> NEW.author_id;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.comments_notify() FROM public, anon, authenticated;
CREATE TRIGGER comments_notify AFTER INSERT ON public.comments
  FOR EACH ROW EXECUTE FUNCTION public.comments_notify();

-- Owner adds a member by email
CREATE FUNCTION public.add_project_member(p_project_id uuid, p_email text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE actor uuid := auth.uid(); target uuid; proj record; actor_name text; inserted int;
BEGIN
  SELECT id, name, owner_id INTO proj FROM public.projects WHERE id = p_project_id;
  IF proj.id IS NULL OR actor IS NULL OR proj.owner_id <> actor THEN
    RAISE EXCEPTION 'Only the project owner can add members';
  END IF;
  SELECT id INTO target FROM public.profiles WHERE lower(email) = lower(trim(p_email)) LIMIT 1;
  IF target IS NULL THEN
    RAISE EXCEPTION 'No one with that email has signed in yet';
  END IF;
  INSERT INTO public.project_members (project_id, user_id, role) VALUES (p_project_id, target, 'member')
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS inserted = ROW_COUNT;
  IF inserted = 0 THEN RAISE EXCEPTION 'That person is already in this project'; END IF;
  SELECT display_name INTO actor_name FROM public.profiles WHERE id = actor;
  INSERT INTO public.notifications (user_id, kind, message, project_id)
  VALUES (target, 'added', COALESCE(actor_name, 'Someone') || ' added you to "' || proj.name || '"', p_project_id);
  RETURN target;
END $$;
REVOKE EXECUTE ON FUNCTION public.add_project_member(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.add_project_member(uuid, text) TO authenticated, service_role;

-- Unassign tasks when a member leaves or is removed
CREATE FUNCTION public.unassign_removed_member()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  UPDATE public.tasks SET assignee_id = NULL WHERE project_id = OLD.project_id AND assignee_id = OLD.user_id;
  RETURN OLD;
END $$;
REVOKE EXECUTE ON FUNCTION public.unassign_removed_member() FROM public, anon, authenticated;
CREATE TRIGGER project_members_unassign AFTER DELETE ON public.project_members
  FOR EACH ROW EXECUTE FUNCTION public.unassign_removed_member();

ALTER PUBLICATION supabase_realtime ADD TABLE public.tasks, public.comments, public.notifications;