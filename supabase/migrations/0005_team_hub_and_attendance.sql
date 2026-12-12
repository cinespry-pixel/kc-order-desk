-- =============================================================================
-- KC ORDER DESK — 0005 Team & Creative Hub, Tasks, Content Ideas, Chat & Attendance
-- =============================================================================

ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'ecommerce_manager';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'creative_staff';

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS job_title text NOT NULL DEFAULT 'Operations';

INSERT INTO public.roles (id, display_name, description, permissions) VALUES
('ecommerce_manager', 'Ecommerce Manager', 'Full operational oversight across orders, task assignment, update requests, content approvals, attendance, and team chat.', '{"read_all": true, "mutate_orders": true, "manage_tasks": true, "manage_content": true}'::jsonb),
('creative_staff', 'Creative Team', 'Video Editor & Camera Man access: tasks, update submissions, content creation studio with references, attendance logging, and team chat.', '{"read_all": false, "manage_tasks": false, "manage_content": true}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- TEAM TASKS & UPDATE REQUESTS
-- -----------------------------------------------------------------------------
CREATE TYPE public.task_status AS ENUM (
  'todo',
  'in_progress',
  'in_review',
  'changes_needed',
  'completed'
);

CREATE TYPE public.task_category AS ENUM (
  'video_editing',
  'camera_shoot',
  'ecommerce_ops',
  'content_design',
  'general'
);

CREATE TABLE public.team_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  category public.task_category NOT NULL DEFAULT 'general',
  priority public.order_priority NOT NULL DEFAULT 'normal',
  status public.task_status NOT NULL DEFAULT 'todo',
  assigned_to uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  due_at timestamptz,
  reference_url text,
  update_requested boolean NOT NULL DEFAULT false,
  update_request_note text,
  update_requested_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  update_requested_at timestamptz,
  last_update_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_team_tasks_assignee ON public.team_tasks(assigned_to, status);
CREATE TRIGGER trg_team_tasks_updated_at BEFORE UPDATE ON public.team_tasks FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.task_updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.team_tasks(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('update_request', 'progress_update', 'status_change')),
  message text NOT NULL,
  deliverable_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_task_updates_task ON public.task_updates(task_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- ATTENDANCE (LOGIN / LOGOUT TIME SYSTEM IN IST)
-- -----------------------------------------------------------------------------
CREATE TABLE public.attendance_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  business_date date NOT NULL DEFAULT public.ist_business_date(now()),
  login_at timestamptz NOT NULL DEFAULT now(),
  logout_at timestamptz,
  duration_minutes integer,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_attendance_user_date ON public.attendance_sessions(user_id, business_date DESC);
CREATE TRIGGER trg_attendance_updated_at BEFORE UPDATE ON public.attendance_sessions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- CONTENT CREATION STUDIO (IDEAS + REFERENCES + DISCUSSIONS)
-- -----------------------------------------------------------------------------
CREATE TYPE public.content_stage AS ENUM (
  'idea',
  'scripting',
  'shooting',
  'editing',
  'review',
  'approved',
  'published'
);

CREATE TABLE public.content_ideas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  format text NOT NULL DEFAULT 'Instagram Reel',
  platform text NOT NULL DEFAULT 'Instagram',
  stage public.content_stage NOT NULL DEFAULT 'idea',
  brief text NOT NULL,
  reference_links jsonb NOT NULL DEFAULT '[]'::jsonb,
  shoot_owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  edit_owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  manager_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_publish_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_content_ideas_updated_at BEFORE UPDATE ON public.content_ideas FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.content_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id uuid NOT NULL REFERENCES public.content_ideas(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL,
  reference_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_content_comments_idea ON public.content_comments(idea_id, created_at ASC);

-- -----------------------------------------------------------------------------
-- TEAM CHAT (CHANNELS & DIRECT MESSAGES)
-- -----------------------------------------------------------------------------
CREATE TABLE public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_key text NOT NULL,
  recipient_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(trim(body)) > 0),
  reference_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_chat_messages_channel ON public.chat_messages(channel_key, created_at ASC);

-- -----------------------------------------------------------------------------
-- RLS POLICIES FOR NEW TABLES
-- -----------------------------------------------------------------------------
ALTER TABLE public.team_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_ideas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY team_tasks_read ON public.team_tasks FOR SELECT TO authenticated USING (true);
CREATE POLICY team_tasks_write ON public.team_tasks FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY task_updates_read ON public.task_updates FOR SELECT TO authenticated USING (true);
CREATE POLICY task_updates_insert ON public.task_updates FOR INSERT TO authenticated WITH CHECK (author_id = auth.uid());

CREATE POLICY attendance_read ON public.attendance_sessions FOR SELECT TO authenticated USING (true);
CREATE POLICY attendance_write ON public.attendance_sessions FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.is_team_lead())
  WITH CHECK (user_id = auth.uid() OR public.is_team_lead());

CREATE POLICY content_ideas_all ON public.content_ideas FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY content_comments_read ON public.content_comments FOR SELECT TO authenticated USING (true);
CREATE POLICY content_comments_insert ON public.content_comments FOR INSERT TO authenticated WITH CHECK (author_id = auth.uid());

CREATE POLICY chat_messages_read ON public.chat_messages FOR SELECT TO authenticated
  USING (recipient_id IS NULL OR recipient_id = auth.uid() OR sender_id = auth.uid());
CREATE POLICY chat_messages_insert ON public.chat_messages FOR INSERT TO authenticated
  WITH CHECK (sender_id = auth.uid());
