-- Follows the merged team-access changes (0184-0194); makes their new functions and columns visible to the API.
NOTIFY pgrst, 'reload schema';