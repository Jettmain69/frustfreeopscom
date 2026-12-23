-- The pre-request check runs for every Data API call, signed-out visitors included. It returns at once for them,
-- but they must be allowed to call it, or every public page request is refused before it starts.
GRANT EXECUTE ON FUNCTION public.check_request_access() TO anon;
NOTIFY pgrst, 'reload schema';