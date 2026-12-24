CREATE FUNCTION public.ring_public_explore() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE changed boolean := false;
BEGIN
 IF TG_OP = 'INSERT' THEN SELECT EXISTS(SELECT 1 FROM new_rows) INTO changed;
 ELSIF TG_OP = 'DELETE' THEN SELECT EXISTS(SELECT 1 FROM old_rows) INTO changed;
 ELSIF TG_TABLE_NAME = 'public_task_listings' THEN
  SELECT EXISTS(SELECT 1 FROM new_rows n JOIN old_rows o USING(task_id) WHERE (n.listed,n.public_id) IS DISTINCT FROM (o.listed,o.public_id)) INTO changed;
 ELSIF TG_TABLE_NAME = 'tasks' THEN
  SELECT EXISTS(SELECT 1 FROM new_rows n JOIN old_rows o USING(id) WHERE (n.status,n.title,n.description,n.category,n.price,n.approved_price,n.hourly_rate,n.pricing_type,n.deadline,n.created_at,n.taken_down_at,n.preferred_worker_id,n.client_id) IS DISTINCT FROM (o.status,o.title,o.description,o.category,o.price,o.approved_price,o.hourly_rate,o.pricing_type,o.deadline,o.created_at,o.taken_down_at,o.preferred_worker_id,o.client_id) AND (EXISTS(SELECT 1 FROM public.public_task_listings l WHERE l.task_id=n.id AND l.listed) OR n.status::text='approved' OR o.status::text='approved')) INTO changed;
 ELSIF TG_TABLE_NAME = 'profiles' THEN
  SELECT EXISTS(SELECT 1 FROM new_rows n JOIN old_rows o USING(user_id) WHERE (n.country,n.access_revoked,n.banned_at,n.deactivated_at) IS DISTINCT FROM (o.country,o.access_revoked,o.banned_at,o.deactivated_at) AND EXISTS(SELECT 1 FROM public.tasks t JOIN public.public_task_listings l ON l.task_id=t.id AND l.listed WHERE t.client_id=n.user_id)) INTO changed;
 ELSIF TG_TABLE_NAME = 'platform_config' THEN
  SELECT EXISTS(SELECT 1 FROM new_rows n JOIN old_rows o USING(key) WHERE n.key='public_connecting_enabled' AND n.enabled IS DISTINCT FROM o.enabled) INTO changed;
 END IF;
 IF changed THEN
  BEGIN PERFORM realtime.send('{}'::jsonb, 'ring', 'public-explore', true);
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.ring_public_explore() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER ring_public_listing_insert AFTER INSERT ON public.public_task_listings REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.ring_public_explore();
CREATE TRIGGER ring_public_listing_update AFTER UPDATE ON public.public_task_listings REFERENCING NEW TABLE AS new_rows OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.ring_public_explore();
CREATE TRIGGER ring_public_listing_delete AFTER DELETE ON public.public_task_listings REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.ring_public_explore();
CREATE TRIGGER ring_public_task_update AFTER UPDATE ON public.tasks REFERENCING NEW TABLE AS new_rows OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.ring_public_explore();
CREATE TRIGGER ring_public_profile_update AFTER UPDATE ON public.profiles REFERENCING NEW TABLE AS new_rows OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.ring_public_explore();
CREATE TRIGGER ring_public_config_update AFTER UPDATE ON public.platform_config REFERENCING NEW TABLE AS new_rows OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.ring_public_explore();
CREATE POLICY "Visitors can hear the data-free public preview bell" ON realtime.messages FOR SELECT TO anon, authenticated USING (realtime.topic() = 'public-explore');