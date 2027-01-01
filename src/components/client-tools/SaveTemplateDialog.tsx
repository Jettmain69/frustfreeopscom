import { professionalWording } from "@/lib/member-wording";
import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { taskConfigurationSchema, type ConfigurationInput } from '@/lib/client-tools';
import { useRefreshTools } from '@/hooks/use-client-tools';
import { toast } from '@/hooks/use-toast';
export function SaveTemplateDialog({ configuration, onClose }: { configuration: ConfigurationInput; onClose:()=>void }) {
  const [name,setName]=useState(configuration.title);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const refresh=useRefreshTools();
  const save=async()=>{const c=taskConfigurationSchema.safeParse(configuration);if(!c.success){setError(c.error.issues[0]?.message??'Complete task details first.');return;}setBusy(true);const {error}=await supabase.rpc('save_task_template',{_id:null,_name:name,_configuration:c.data});setBusy(false);if(error){setError(error.message);return;}await refresh();toast({title:'Template saved',description:'Nothing was posted or charged.'});onClose();};
  return <Dialog open onOpenChange={o=>{if(!o&&!busy)onClose();}}><DialogContent className="workspace-theme"><DialogHeader><DialogTitle>Save as Template</DialogTitle><DialogDescription>{configuration.title}</DialogDescription></DialogHeader><Label htmlFor="save-template-name">Template name</Label><Input id="save-template-name" maxLength={140} value={name} onChange={e=>setName(e.target.value)}/>{error&&<p role="alert" className="text-destructive">{professionalWording(error)}</p>}<DialogFooter><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button disabled={busy||!name.trim()} onClick={()=>void save()}>{busy?'Saving…':'Save Template'}</Button></DialogFooter></DialogContent></Dialog>;
}
