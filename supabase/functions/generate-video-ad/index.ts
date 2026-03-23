import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
...
    // Start scene 0 as an explicit background task so the request survives after this function responds.
    const scene0Body = {
      projectId,
      sceneIndex: 0,
      prompt: sceneConfigs[0].prompt,
      aspectRatio: veoAspectRatio,
      durationSeconds: 15,
      imageUrl: referenceImageUrl || undefined,
      pipeline: true,
      totalScenes: sceneConfigs.length,
    };

    console.log(`Pipeline: starting scene 0/${sceneConfigs.length} in background task`);

    EdgeRuntime.waitUntil(
      fetch(veoFunctionUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${supabaseServiceKey}`,
        },
        body: JSON.stringify(scene0Body),
      })
        .then(async (response) => {
          const responseText = await response.text();
          if (!response.ok) {
            throw new Error(`Scene 0 start failed [${response.status}]: ${responseText}`);
          }
          console.log(`Scene 0 start acknowledged [${response.status}]: ${responseText.slice(0, 300)}`);
        })
        .catch((err) => {
          console.error("Scene 0 background start error:", err);
        }),
    );

    console.log(`Video ad orchestrator done in <150s. ${sceneConfigs.length} scenes queued.`);

    return new Response(JSON.stringify({
      success: true,
      pipelineStarted: true,
      totalScenes: sceneConfigs.length,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    console.error("generate-video-ad error:", err);
    // Try to mark project as failed and refund
    try {
      const body = await req.clone().json().catch(() => ({}));
      const projectId = body?.projectId;
      if (projectId) {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const sb = createClient(supabaseUrl, supabaseServiceKey);
        const proj = await sb.from("projects").select("user_id").eq("id", projectId).single();
        if (proj.data) {
          await sb.rpc("add_credits", {
            p_user_id: proj.data.user_id, p_amount: 12,
            p_type: "refund", p_description: "Video ad generation failed — refund",
          });
        }
        await sb.from("projects").update({ status: "failed" }).eq("id", projectId);
        await sb.from("generation_failures").insert({
          project_id: projectId,
          user_id: proj.data?.user_id || "",
          error_summary: `Orchestrator error: ${err.message}`,
        });
      }
    } catch (cleanupErr) {
      console.error("Cleanup after orchestrator error failed:", cleanupErr);
    }
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
