import { supabase } from "@/integrations/supabase/client";

/**
 * Generate a short, unique slug (12 chars, alphanumeric mixed-case).
 * Checks the projects table to ensure no collision.
 */
export async function generateUniqueSlug(): Promise<string> {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const len = 12;

  for (let attempt = 0; attempt < 10; attempt++) {
    let slug = '';
    const array = crypto.getRandomValues(new Uint8Array(len));
    for (let i = 0; i < len; i++) {
      slug += chars[array[i] % chars.length];
    }

    const { data } = await supabase
      .from('projects')
      .select('id')
      .eq('slug', slug)
      .maybeSingle();

    if (!data) return slug;
  }

  // Fallback: use timestamp + random
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}
