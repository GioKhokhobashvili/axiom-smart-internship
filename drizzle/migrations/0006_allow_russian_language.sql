ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_preferred_language_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_preferred_language_check CHECK (preferred_language IN ('ka', 'en', 'ru'));
ALTER TABLE public.assistants DROP CONSTRAINT IF EXISTS assistants_default_language_check;
ALTER TABLE public.assistants ADD CONSTRAINT assistants_default_language_check CHECK (default_language IN ('ka', 'en', 'ru'));