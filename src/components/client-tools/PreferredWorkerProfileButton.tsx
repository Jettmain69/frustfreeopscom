import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useAuth } from '@/contexts/auth-context';
import { useFavoriteWorkers } from '@/hooks/use-favorite-workers';
import { useRefreshTools } from '@/hooks/use-client-tools';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
export function PreferredWorkerProfileButton({workerId,name}:{workerId:string;name:string}){
 const {profile,role,user}=useAuth();const favorites=useFavoriteWorkers();const refresh=useRefreshTools();const [busy,setBusy]=useState(false);
 if(role!=='client'||profile?.plan!=='pro'||user?.id===workerId)return null;
 if(favorites.ids.has(workerId))return <Button asChild size="sm" variant="outline"><Link to="/client-tools?tool=preferred">Preferred Professionals</Link></Button>;
 const add=async()=>{setBusy(true);const {error}=await supabase.rpc('set_preferred_worker',{_worker_id:workerId,_preferred:true});setBusy(false);if(error){toast({variant:'destructive',title:'Professional could not be saved',description:error.message});return;}await refresh();toast({title:'Preferred professional added',description:name});};
 return <Button size="sm" variant="outline" disabled={busy} onClick={()=>void add()}><Heart className="h-4 w-4"/>Add to Preferred Professionals</Button>;
}
