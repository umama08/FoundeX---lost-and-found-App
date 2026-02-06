-- 1. Ensure the bucket exists and is public
-- If the bucket doesn't exist, this will create it
INSERT INTO storage.buckets (id, name, public)
VALUES ('item-images', 'item-images', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- 2. Drop existing policies to avoid conflicts
DROP POLICY IF EXISTS "Public View Items" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated Upload" ON storage.objects;
DROP POLICY IF EXISTS "Allow All Access to item-images" ON storage.objects;

-- 3. Create a policy to allow PUBLIC (anonymous) access to view images
CREATE POLICY "Public View Items"
ON storage.objects FOR SELECT
USING ( bucket_id = 'item-images' );

-- 4. Create a policy to allow authenticated users to upload images
CREATE POLICY "Authenticated Upload"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK ( bucket_id = 'item-images' );

-- 5. Ensure the items table allows everyone to see photos
-- (Check if RLS is enabled and if a policy exists)
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view items" ON public.items;
CREATE POLICY "Anyone can view items"
ON public.items FOR SELECT
USING ( true );

-- 6. Ensure everyone can see the photos regardless of user_id
-- This specifically targets the photo column access if refined RLS is used.
GRANT SELECT ON TABLE public.items TO anon, authenticated;
