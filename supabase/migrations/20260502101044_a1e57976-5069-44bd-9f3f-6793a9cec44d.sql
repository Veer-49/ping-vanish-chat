-- Chat media bucket (public read so images/videos can be displayed via URL)
INSERT INTO storage.buckets (id, name, public)
VALUES ('chat-media', 'chat-media', true)
ON CONFLICT (id) DO NOTHING;

-- Anyone can read (bucket is public, but add explicit policy too)
CREATE POLICY "Chat media is viewable by authenticated users"
ON storage.objects FOR SELECT
TO authenticated
USING (bucket_id = 'chat-media');

-- Users can upload only to a folder named by their user id
CREATE POLICY "Users can upload their own chat media"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'chat-media'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can update their own chat media"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'chat-media'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can delete their own chat media"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'chat-media'
  AND auth.uid()::text = (storage.foldername(name))[1]
);