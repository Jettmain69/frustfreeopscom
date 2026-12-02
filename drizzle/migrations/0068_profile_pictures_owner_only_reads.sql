DROP POLICY IF EXISTS "Signed-in members view profile pictures" ON storage.objects;

CREATE POLICY "Members read their own profile picture"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'profile-avatars'
  AND (storage.foldername(name))[1] = ((SELECT auth.uid()))::text
);