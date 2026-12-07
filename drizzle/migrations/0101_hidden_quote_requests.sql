CREATE TABLE public.hidden_quote_requests (
  worker_id uuid NOT NULL DEFAULT auth.uid(),
  quote_request_id uuid NOT NULL REFERENCES public.quote_requests(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (worker_id, quote_request_id)
);
GRANT SELECT, INSERT, DELETE ON public.hidden_quote_requests TO authenticated;
GRANT ALL ON public.hidden_quote_requests TO service_role;
ALTER TABLE public.hidden_quote_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read their own hidden quotation requests" ON public.hidden_quote_requests FOR SELECT TO authenticated USING (worker_id = (SELECT auth.uid()));
CREATE POLICY "Members hide quotation requests for themselves" ON public.hidden_quote_requests FOR INSERT TO authenticated WITH CHECK (worker_id = (SELECT auth.uid()));
CREATE POLICY "Members unhide their own quotation requests" ON public.hidden_quote_requests FOR DELETE TO authenticated USING (worker_id = (SELECT auth.uid()));