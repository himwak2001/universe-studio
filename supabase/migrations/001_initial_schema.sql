-- ============================================================================
-- Universe Studio — Initial PostgreSQL Schema, RLS Policies, and Public Views
-- Migration: 001_initial_schema.sql
-- ============================================================================
-- Security Model:
--   1. All 8 base tables live in `public` with RLS enabled.
--   2. `anon` has ZERO direct table privileges on any base table (REVOKE ALL).
--      This prevents leaking private columns via PostgREST `?select=*` queries.
--   3. `authenticated` users can access/modify ONLY records where `owner_id = auth.uid()`.
--   4. Anonymous visitors and public pages read exclusively from `public_*` views,
--      which omit all private columns and enforce published/public status checks
--      across the entire parent hierarchy.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Shared trigger function to maintain updated_at timestamps
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. UNIVERSES
-- ============================================================================
CREATE TABLE public.universes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  world_rules TEXT NOT NULL DEFAULT '',
  private_notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  is_public BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT universes_owner_slug_unique UNIQUE (owner_id, slug)
);

CREATE INDEX idx_universes_owner_id ON public.universes(owner_id);
CREATE INDEX idx_universes_public_status ON public.universes(status, is_public);

CREATE TRIGGER trg_universes_updated_at
  BEFORE UPDATE ON public.universes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 2. STORIES
-- ============================================================================
CREATE TABLE public.stories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  universe_id UUID NOT NULL REFERENCES public.universes(id) ON DELETE RESTRICT,
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  synopsis TEXT NOT NULL DEFAULT '',
  genre TEXT NOT NULL DEFAULT '',
  private_notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'IN_REVIEW', 'APPROVED', 'PUBLISHED', 'ARCHIVED')),
  is_public BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT stories_universe_slug_unique UNIQUE (universe_id, slug)
);

CREATE INDEX idx_stories_owner_id ON public.stories(owner_id);
CREATE INDEX idx_stories_universe_id ON public.stories(universe_id);
CREATE INDEX idx_stories_status_public ON public.stories(status, is_public);

CREATE TRIGGER trg_stories_updated_at
  BEFORE UPDATE ON public.stories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 3. SEASONS
-- ============================================================================
CREATE TABLE public.seasons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  story_id UUID NOT NULL REFERENCES public.stories(id) ON DELETE RESTRICT,
  season_number INTEGER NOT NULL CHECK (season_number > 0),
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  description TEXT NOT NULL DEFAULT '',
  private_notes TEXT NOT NULL DEFAULT '',
  is_public BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT seasons_story_number_unique UNIQUE (story_id, season_number)
);

CREATE INDEX idx_seasons_owner_id ON public.seasons(owner_id);
CREATE INDEX idx_seasons_story_id ON public.seasons(story_id);

CREATE TRIGGER trg_seasons_updated_at
  BEFORE UPDATE ON public.seasons
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 4. EPISODES
-- ============================================================================
CREATE TABLE public.episodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  story_id UUID NOT NULL REFERENCES public.stories(id) ON DELETE RESTRICT,
  season_id UUID REFERENCES public.seasons(id) ON DELETE SET NULL,
  episode_number INTEGER NOT NULL CHECK (episode_number > 0),
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  summary TEXT NOT NULL DEFAULT '',
  content_markdown TEXT NOT NULL DEFAULT '',
  word_count INTEGER NOT NULL DEFAULT 0 CHECK (word_count >= 0),
  continuity_notes TEXT NOT NULL DEFAULT '',
  private_notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'IN_REVIEW', 'APPROVED', 'PUBLISHED', 'ARCHIVED')),
  published_at TIMESTAMPTZ,
  last_saved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT episodes_story_slug_unique UNIQUE (story_id, slug)
);

CREATE INDEX idx_episodes_owner_id ON public.episodes(owner_id);
CREATE INDEX idx_episodes_story_id ON public.episodes(story_id);
CREATE INDEX idx_episodes_season_id ON public.episodes(season_id);
CREATE INDEX idx_episodes_status ON public.episodes(status);
CREATE INDEX idx_episodes_order ON public.episodes(story_id, season_id, episode_number);

CREATE TRIGGER trg_episodes_updated_at
  BEFORE UPDATE ON public.episodes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 5. STORY REVISIONS (Episode Markdown Revision History)
-- ============================================================================
CREATE TABLE public.story_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  episode_id UUID NOT NULL REFERENCES public.episodes(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL CHECK (revision_number > 0),
  title TEXT NOT NULL,
  content_markdown TEXT NOT NULL,
  word_count INTEGER NOT NULL DEFAULT 0 CHECK (word_count >= 0),
  change_note TEXT NOT NULL DEFAULT '',
  is_autosave BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT story_revisions_episode_num_unique UNIQUE (episode_id, revision_number)
);

CREATE INDEX idx_story_revisions_owner_id ON public.story_revisions(owner_id);
CREATE INDEX idx_story_revisions_episode_id ON public.story_revisions(episode_id, revision_number DESC);

-- ============================================================================
-- 6. CHARACTERS
-- ============================================================================
CREATE TABLE public.characters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  universe_id UUID NOT NULL REFERENCES public.universes(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  role_title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  background TEXT NOT NULL DEFAULT '',
  personality TEXT NOT NULL DEFAULT '',
  motivations TEXT NOT NULL DEFAULT '',
  goals TEXT NOT NULL DEFAULT '',
  relationships_summary TEXT NOT NULL DEFAULT '',
  character_arc TEXT NOT NULL DEFAULT '',
  first_appearance_story_id UUID REFERENCES public.stories(id) ON DELETE SET NULL,
  first_appearance_episode_id UUID REFERENCES public.episodes(id) ON DELETE SET NULL,
  associated_story_ids UUID[] NOT NULL DEFAULT '{}',
  private_notes TEXT NOT NULL DEFAULT '',
  is_public BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT characters_universe_slug_unique UNIQUE (universe_id, slug)
);

CREATE INDEX idx_characters_owner_id ON public.characters(owner_id);
CREATE INDEX idx_characters_universe_id ON public.characters(universe_id);
CREATE INDEX idx_characters_public ON public.characters(universe_id, is_public);

CREATE TRIGGER trg_characters_updated_at
  BEFORE UPDATE ON public.characters
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 7. CLUES (Mystery & Clue Registry)
-- ============================================================================
CREATE TABLE public.clues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  universe_id UUID NOT NULL REFERENCES public.universes(id) ON DELETE RESTRICT,
  clue_code TEXT NOT NULL CHECK (char_length(trim(clue_code)) > 0),
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  description TEXT NOT NULL DEFAULT '',
  first_appearance TEXT NOT NULL DEFAULT '',
  story_id UUID REFERENCES public.stories(id) ON DELETE SET NULL,
  episode_id UUID REFERENCES public.episodes(id) ON DELETE SET NULL,
  actual_meaning TEXT NOT NULL DEFAULT '',
  intended_revelation TEXT NOT NULL DEFAULT '',
  reveal_status TEXT NOT NULL DEFAULT 'UNREVEALED' CHECK (reveal_status IN ('UNREVEALED', 'HINTED', 'REVEALED', 'RED_HERRING')),
  related_character_ids UUID[] NOT NULL DEFAULT '{}',
  related_events TEXT NOT NULL DEFAULT '',
  private_notes TEXT NOT NULL DEFAULT '',
  is_public BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT clues_universe_code_unique UNIQUE (universe_id, clue_code)
);

CREATE INDEX idx_clues_owner_id ON public.clues(owner_id);
CREATE INDEX idx_clues_universe_id ON public.clues(universe_id);
CREATE INDEX idx_clues_story_id ON public.clues(story_id);
CREATE INDEX idx_clues_episode_id ON public.clues(episode_id);
CREATE INDEX idx_clues_public ON public.clues(universe_id, is_public, reveal_status);

CREATE TRIGGER trg_clues_updated_at
  BEFORE UPDATE ON public.clues
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 8. UNIVERSE CONNECTIONS
-- ============================================================================
CREATE TABLE public.universe_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  universe_id UUID NOT NULL REFERENCES public.universes(id) ON DELETE RESTRICT,
  connection_type TEXT NOT NULL CHECK (connection_type IN ('CLUE_LINK', 'CHARACTER_EVENT', 'OBJECT_APPEARANCE', 'HISTORICAL_EVENT', 'FORESHADOWING', 'OTHER')),
  source_type TEXT NOT NULL CHECK (source_type IN ('STORY', 'EPISODE', 'CLUE', 'CHARACTER')),
  source_id UUID NOT NULL,
  source_label TEXT NOT NULL DEFAULT '',
  target_type TEXT NOT NULL CHECK (target_type IN ('STORY', 'EPISODE', 'CLUE', 'CHARACTER')),
  target_id UUID NOT NULL,
  target_label TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
  description TEXT NOT NULL DEFAULT '',
  private_explanation TEXT NOT NULL DEFAULT '',
  is_public BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_universe_connections_owner_id ON public.universe_connections(owner_id);
CREATE INDEX idx_universe_connections_universe_id ON public.universe_connections(universe_id);
CREATE INDEX idx_universe_connections_source ON public.universe_connections(source_type, source_id);
CREATE INDEX idx_universe_connections_target ON public.universe_connections(target_type, target_id);

CREATE TRIGGER trg_universe_connections_updated_at
  BEFORE UPDATE ON public.universe_connections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- ROW LEVEL SECURITY & PRIVILEGE HARDENING
-- ============================================================================

-- Enable RLS on every application table
ALTER TABLE public.universes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.episodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.story_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.characters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.universe_connections ENABLE ROW LEVEL SECURITY;

-- Strip all direct privileges from anon on all private/base tables
REVOKE ALL ON TABLE
  public.universes,
  public.stories,
  public.seasons,
  public.episodes,
  public.story_revisions,
  public.characters,
  public.clues,
  public.universe_connections
FROM anon;

-- Grant table privileges to authenticated users (RLS still restricts rows to owner_id = auth.uid())
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.universes,
  public.stories,
  public.seasons,
  public.episodes,
  public.story_revisions,
  public.characters,
  public.clues,
  public.universe_connections
TO authenticated;

-- ----------------------------------------------------------------------------
-- Authenticated Owner Policies (strict ownership + parent ownership checks)
-- ----------------------------------------------------------------------------

CREATE POLICY "Owner full access on universes"
  ON public.universes
  FOR ALL
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Owner full access on stories"
  ON public.stories
  FOR ALL
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (
    auth.uid() = owner_id
    AND EXISTS (
      SELECT 1 FROM public.universes u
      WHERE u.id = universe_id AND u.owner_id = auth.uid()
    )
  );

CREATE POLICY "Owner full access on seasons"
  ON public.seasons
  FOR ALL
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (
    auth.uid() = owner_id
    AND EXISTS (
      SELECT 1 FROM public.stories s
      WHERE s.id = story_id AND s.owner_id = auth.uid()
    )
  );

CREATE POLICY "Owner full access on episodes"
  ON public.episodes
  FOR ALL
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (
    auth.uid() = owner_id
    AND EXISTS (
      SELECT 1 FROM public.stories s
      WHERE s.id = story_id AND s.owner_id = auth.uid()
    )
    AND (
      season_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.seasons sn
        WHERE sn.id = season_id AND sn.story_id = story_id AND sn.owner_id = auth.uid()
      )
    )
  );

CREATE POLICY "Owner full access on story_revisions"
  ON public.story_revisions
  FOR ALL
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (
    auth.uid() = owner_id
    AND EXISTS (
      SELECT 1 FROM public.episodes e
      WHERE e.id = episode_id AND e.owner_id = auth.uid()
    )
  );

CREATE POLICY "Owner full access on characters"
  ON public.characters
  FOR ALL
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (
    auth.uid() = owner_id
    AND EXISTS (
      SELECT 1 FROM public.universes u
      WHERE u.id = universe_id AND u.owner_id = auth.uid()
    )
  );

CREATE POLICY "Owner full access on clues"
  ON public.clues
  FOR ALL
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (
    auth.uid() = owner_id
    AND EXISTS (
      SELECT 1 FROM public.universes u
      WHERE u.id = universe_id AND u.owner_id = auth.uid()
    )
  );

CREATE POLICY "Owner full access on universe_connections"
  ON public.universe_connections
  FOR ALL
  TO authenticated
  USING (auth.uid() = owner_id)
  WITH CHECK (
    auth.uid() = owner_id
    AND EXISTS (
      SELECT 1 FROM public.universes u
      WHERE u.id = universe_id AND u.owner_id = auth.uid()
    )
  );

-- ============================================================================
-- PUBLIC READ-ONLY VIEWS (Safe Fields Only, Published Content Only)
-- ============================================================================
-- These views intentionally omit all private_notes, continuity_notes,
-- intended_revelation, private_explanation, and unrevealed clue meanings.

CREATE OR REPLACE VIEW public.public_universes AS
SELECT
  u.id,
  u.title,
  u.slug,
  u.tagline,
  u.description,
  u.world_rules,
  u.created_at,
  u.updated_at
FROM public.universes u
WHERE u.is_public = true
  AND u.status = 'PUBLISHED';

CREATE OR REPLACE VIEW public.public_stories AS
SELECT
  s.id,
  s.universe_id,
  s.title,
  s.slug,
  s.synopsis,
  s.genre,
  s.sort_order,
  s.published_at,
  s.created_at,
  s.updated_at
FROM public.stories s
JOIN public.universes u ON u.id = s.universe_id
WHERE s.status = 'PUBLISHED'
  AND s.is_public = true
  AND u.is_public = true
  AND u.status = 'PUBLISHED';

CREATE OR REPLACE VIEW public.public_seasons AS
SELECT
  sn.id,
  sn.story_id,
  sn.season_number,
  sn.title,
  sn.description,
  sn.created_at,
  sn.updated_at
FROM public.seasons sn
JOIN public.stories s ON s.id = sn.story_id
JOIN public.universes u ON u.id = s.universe_id
WHERE sn.is_public = true
  AND s.status = 'PUBLISHED'
  AND s.is_public = true
  AND u.is_public = true
  AND u.status = 'PUBLISHED';

CREATE OR REPLACE VIEW public.public_episodes AS
SELECT
  e.id,
  e.story_id,
  e.season_id,
  e.episode_number,
  e.title,
  e.slug,
  e.summary,
  e.content_markdown,
  e.word_count,
  e.published_at,
  e.created_at,
  e.updated_at
FROM public.episodes e
JOIN public.stories s ON s.id = e.story_id
JOIN public.universes u ON u.id = s.universe_id
LEFT JOIN public.seasons sn ON sn.id = e.season_id
WHERE e.status = 'PUBLISHED'
  AND s.status = 'PUBLISHED'
  AND s.is_public = true
  AND u.is_public = true
  AND u.status = 'PUBLISHED'
  AND (e.season_id IS NULL OR sn.is_public = true);

CREATE OR REPLACE VIEW public.public_characters AS
SELECT
  ch.id,
  ch.universe_id,
  ch.name,
  ch.slug,
  ch.role_title,
  ch.description,
  ch.background,
  ch.personality,
  ch.motivations,
  ch.goals,
  ch.relationships_summary,
  ch.character_arc,
  ch.first_appearance_story_id,
  ch.first_appearance_episode_id,
  ch.associated_story_ids,
  ch.created_at,
  ch.updated_at
FROM public.characters ch
JOIN public.universes u ON u.id = ch.universe_id
WHERE ch.is_public = true
  AND u.is_public = true
  AND u.status = 'PUBLISHED';

CREATE OR REPLACE VIEW public.public_clues AS
SELECT
  cl.id,
  cl.universe_id,
  cl.clue_code,
  cl.title,
  cl.description,
  cl.first_appearance,
  cl.story_id,
  cl.episode_id,
  cl.reveal_status,
  CASE
    WHEN cl.reveal_status = 'REVEALED' THEN cl.actual_meaning
    ELSE NULL
  END AS revealed_meaning,
  cl.related_character_ids,
  cl.related_events,
  cl.created_at,
  cl.updated_at
FROM public.clues cl
JOIN public.universes u ON u.id = cl.universe_id
WHERE cl.is_public = true
  AND u.is_public = true
  AND u.status = 'PUBLISHED';

CREATE OR REPLACE VIEW public.public_connections AS
SELECT
  uc.id,
  uc.universe_id,
  uc.connection_type,
  uc.source_type,
  uc.source_id,
  uc.source_label,
  uc.target_type,
  uc.target_id,
  uc.target_label,
  uc.title,
  uc.description,
  uc.created_at,
  uc.updated_at
FROM public.universe_connections uc
JOIN public.universes u ON u.id = uc.universe_id
WHERE uc.is_public = true
  AND u.is_public = true
  AND u.status = 'PUBLISHED';

-- Grant SELECT-only access on public views to anon and authenticated roles
GRANT SELECT ON
  public.public_universes,
  public.public_stories,
  public.public_seasons,
  public.public_episodes,
  public.public_characters,
  public.public_clues,
  public.public_connections
TO anon, authenticated;
