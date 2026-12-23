-- Profile and subscription saves ring only the member's existing private doorbell, never on frequent last-seen updates.
CREATE TRIGGER ring_profile_settings AFTER UPDATE OF plan,worker_plan,name,avatar_url,bio,skills,portfolio_url,years_experience,business_name,industry,business_description,typical_needs,notification_preferences,profile_visibility,show_online_status,privacy_preferences,billing_details,deactivated_at
 ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.ring_users('user_id');
NOTIFY pgrst,'reload schema';
