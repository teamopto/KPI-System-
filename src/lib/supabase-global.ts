// GoHighLevel build only: stands in for "@supabase/supabase-js" and uses the copy
// loaded from jsDelivr (window.supabase), looked up when the client is created.
import type { createClient as CreateClient } from "@supabase/supabase-js";

type Global = { supabase?: { createClient: typeof CreateClient } };

export const createClient: typeof CreateClient = ((...args: Parameters<typeof CreateClient>) => {
  const lib = (globalThis as Global).supabase;
  if (!lib) throw new Error("The database library didn't load. Check the connection and reload the page.");
  return lib.createClient(...args);
}) as typeof CreateClient;
