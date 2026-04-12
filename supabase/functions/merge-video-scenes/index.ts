import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ===== MP4 Binary Helpers =====

function readU32(d: Uint8Array, o: number): number {
  return ((d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3]) >>> 0;
}
function readU64(d: Uint8Array, o: number): number {
  return readU32(d, o) * 0x100000000 + readU32(d, o + 4);
}
function writeU32(d: Uint8Array, o: number, v: number) {
  d[o] = (v >>> 24) & 0xff; d[o + 1] = (v >>> 16) & 0xff;
  d[o + 2] = (v >>> 8) & 0xff; d[o + 3] = v & 0xff;
}
function str4(d: Uint8Array, o: number): string {
  return String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3]);
}

// ===== MP4 Box Parsing =====

interface Box { type: string; offset: number; size: number; headerSize: number; }

function parseBoxes(data: Uint8Array, start: number, end: number): Box[] {
  const boxes: Box[] = [];
  let pos = start;
  while (pos + 8 <= end) {
    let size = readU32(data, pos);
    const type = str4(data, pos + 4);
    let headerSize = 8;
    if (size === 1 && pos + 16 <= end) { size = readU64(data, pos + 8); headerSize = 16; }
    else if (size === 0) { size = end - pos; }
    if (size < 8 || pos + size > end) break;
    boxes.push({ type, offset: pos, size, headerSize });
    pos += size;
  }
  return boxes;
}

function findBox(data: Uint8Array, parentBoxes: Box[], type: string): Box | null {
  return parentBoxes.find(b => b.type === type) || null;
}

function childBoxes(data: Uint8Array, parent: Box): Box[] {
  return parseBoxes(data, parent.offset + parent.headerSize, parent.offset + parent.size);
}

// ===== Track Info =====

interface TrackInfo {
  handlerType: string; timescale: number; duration: number;
  stsdRaw: Uint8Array;
  stts: Array<{ count: number; delta: number }>;
  stsz: number[];
  stsc: Array<{ firstChunk: number; samplesPerChunk: number; sdi: number }>;
  chunkOffsets: number[];
  stss: number[] | null;
  ctts: Array<{ count: number; offset: number }> | null;
  tkhdRaw: Uint8Array; mdhdRaw: Uint8Array; hdlrRaw: Uint8Array;
  mediaHeaderRaw: Uint8Array; dinfRaw: Uint8Array;
}

function extractTracks(data: Uint8Array, moovBox: Box): { tracks: TrackInfo[]; mvhdRaw: Uint8Array; mvhdTimescale: number } {
  const mc = childBoxes(data, moovBox);
  const mvhdBox = mc.find(b => b.type === "mvhd")!;
  const mvhdRaw = data.slice(mvhdBox.offset, mvhdBox.offset + mvhdBox.size);
  const mvhdV = data[mvhdBox.offset + mvhdBox.headerSize];
  const mvhdTimescale = mvhdV === 0
    ? readU32(data, mvhdBox.offset + mvhdBox.headerSize + 4 + 8)
    : readU32(data, mvhdBox.offset + mvhdBox.headerSize + 4 + 16);

  const tracks: TrackInfo[] = [];
  for (const trak of mc.filter(b => b.type === "trak")) {
    const tc = childBoxes(data, trak);
    const tkhdBox = tc.find(b => b.type === "tkhd");
    if (!tkhdBox) continue;
    const tkhdRaw = data.slice(tkhdBox.offset, tkhdBox.offset + tkhdBox.size);

    const mdiaBox = tc.find(b => b.type === "mdia");
    if (!mdiaBox) continue;
    const mdiaC = childBoxes(data, mdiaBox);

    const mdhdBox = mdiaC.find(b => b.type === "mdhd");
    if (!mdhdBox) continue;
    const mdhdRaw = data.slice(mdhdBox.offset, mdhdBox.offset + mdhdBox.size);
    const mdhdV = data[mdhdBox.offset + mdhdBox.headerSize];
    const timescale = mdhdV === 0
      ? readU32(data, mdhdBox.offset + mdhdBox.headerSize + 4 + 8)
      : readU32(data, mdhdBox.offset + mdhdBox.headerSize + 4 + 16);
    const duration = mdhdV === 0
      ? readU32(data, mdhdBox.offset + mdhdBox.headerSize + 4 + 12)
      : readU64(data, mdhdBox.offset + mdhdBox.headerSize + 4 + 20);

    const hdlrBox = mdiaC.find(b => b.type === "hdlr")!;
    const hdlrRaw = data.slice(hdlrBox.offset, hdlrBox.offset + hdlrBox.size);
    const handlerType = str4(data, hdlrBox.offset + hdlrBox.headerSize + 8);

    const minfBox = mdiaC.find(b => b.type === "minf");
    if (!minfBox) continue;
    const minfC = childBoxes(data, minfBox);

    const mhBox = minfC.find(b => b.type === "vmhd" || b.type === "smhd");
    const mediaHeaderRaw = mhBox ? data.slice(mhBox.offset, mhBox.offset + mhBox.size) : new Uint8Array(0);
    const dinfBox = minfC.find(b => b.type === "dinf");
    const dinfRaw = dinfBox ? data.slice(dinfBox.offset, dinfBox.offset + dinfBox.size) : new Uint8Array(0);

    const stblBox = minfC.find(b => b.type === "stbl");
    if (!stblBox) continue;
    const sc = childBoxes(data, stblBox);

    const stsdBox = sc.find(b => b.type === "stsd")!;
    const stsdRaw = data.slice(stsdBox.offset, stsdBox.offset + stsdBox.size);

    // stts
    const sttsBox = sc.find(b => b.type === "stts")!;
    const sttsOff = sttsBox.offset + sttsBox.headerSize + 4;
    const sttsN = readU32(data, sttsOff);
    const stts: TrackInfo["stts"] = [];
    for (let i = 0; i < sttsN; i++) stts.push({ count: readU32(data, sttsOff + 4 + i * 8), delta: readU32(data, sttsOff + 8 + i * 8) });

    // stsz
    const stszBox = sc.find(b => b.type === "stsz")!;
    const stszOff = stszBox.offset + stszBox.headerSize + 4;
    const stszDef = readU32(data, stszOff);
    const stszN = readU32(data, stszOff + 4);
    const stsz: number[] = [];
    if (stszDef === 0) { for (let i = 0; i < stszN; i++) stsz.push(readU32(data, stszOff + 8 + i * 4)); }
    else { for (let i = 0; i < stszN; i++) stsz.push(stszDef); }

    // stsc
    const stscBox = sc.find(b => b.type === "stsc")!;
    const stscOff = stscBox.offset + stscBox.headerSize + 4;
    const stscN = readU32(data, stscOff);
    const stsc: TrackInfo["stsc"] = [];
    for (let i = 0; i < stscN; i++) stsc.push({ firstChunk: readU32(data, stscOff + 4 + i * 12), samplesPerChunk: readU32(data, stscOff + 8 + i * 12), sdi: readU32(data, stscOff + 12 + i * 12) });

    // stco / co64
    const stcoBox = sc.find(b => b.type === "stco") || sc.find(b => b.type === "co64");
    const co64 = stcoBox?.type === "co64";
    const chunkOffsets: number[] = [];
    if (stcoBox) {
      const off = stcoBox.offset + stcoBox.headerSize + 4;
      const n = readU32(data, off);
      for (let i = 0; i < n; i++) chunkOffsets.push(co64 ? readU64(data, off + 4 + i * 8) : readU32(data, off + 4 + i * 4));
    }

    // stss
    const stssBox = sc.find(b => b.type === "stss");
    let stss: number[] | null = null;
    if (stssBox) {
      const off = stssBox.offset + stssBox.headerSize + 4;
      const n = readU32(data, off);
      stss = [];
      for (let i = 0; i < n; i++) stss.push(readU32(data, off + 4 + i * 4));
    }

    // ctts
    const cttsBox = sc.find(b => b.type === "ctts");
    let ctts: TrackInfo["ctts"] = null;
    if (cttsBox) {
      const off = cttsBox.offset + cttsBox.headerSize + 4;
      const n = readU32(data, off);
      ctts = [];
      for (let i = 0; i < n; i++) ctts.push({ count: readU32(data, off + 4 + i * 8), offset: readU32(data, off + 8 + i * 8) });
    }

    tracks.push({ handlerType, timescale, duration, stsdRaw, stts, stsz, stsc, chunkOffsets, stss, ctts, tkhdRaw, mdhdRaw, hdlrRaw, mediaHeaderRaw, dinfRaw });
  }
  return { tracks, mvhdRaw, mvhdTimescale };
}

// ===== Combine Tracks =====

interface CombinedTrack extends Omit<TrackInfo, "chunkOffsets"> {
  relOffsets: number[];
}

function combine(t1: TrackInfo[], t2: TrackInfo[], m1Start: number, m1Size: number, m2Start: number): CombinedTrack[] {
  return t1.map((a, i) => {
    const b = t2[i];
    if (!b) return { ...a, relOffsets: a.chunkOffsets.map(o => o - m1Start) };
    const ns = a.stsz.length;
    const nc = a.chunkOffsets.length;
    return {
      ...a,
      duration: a.duration + b.duration,
      stts: [...a.stts, ...b.stts],
      stsz: [...a.stsz, ...b.stsz],
      stsc: [...a.stsc, ...b.stsc.map(e => ({ ...e, firstChunk: e.firstChunk + nc }))],
      relOffsets: [...a.chunkOffsets.map(o => o - m1Start), ...b.chunkOffsets.map(o => m1Size + (o - m2Start))],
      stss: (a.stss || b.stss) ? [...(a.stss || []), ...(b.stss || []).map(s => s + ns)] : null,
      ctts: (a.ctts || b.ctts) ? [...(a.ctts || []), ...(b.ctts || [])] : null,
    };
  });
}

// ===== Write MP4 =====

function makeBox(type: string, ...parts: Uint8Array[]): Uint8Array {
  const cl = parts.reduce((s, p) => s + p.length, 0);
  const b = new Uint8Array(8 + cl);
  writeU32(b, 0, 8 + cl);
  b[4] = type.charCodeAt(0); b[5] = type.charCodeAt(1); b[6] = type.charCodeAt(2); b[7] = type.charCodeAt(3);
  let o = 8;
  for (const p of parts) { b.set(p, o); o += p.length; }
  return b;
}

function fullBox(type: string, v: number, f: number, content: Uint8Array): Uint8Array {
  const vf = new Uint8Array(4);
  writeU32(vf, 0, ((v & 0xff) << 24) | (f & 0xffffff));
  return makeBox(type, vf, content);
}

function wStts(e: TrackInfo["stts"]): Uint8Array {
  const b = new Uint8Array(4 + e.length * 8);
  writeU32(b, 0, e.length);
  e.forEach((x, i) => { writeU32(b, 4 + i * 8, x.count); writeU32(b, 8 + i * 8, x.delta); });
  return fullBox("stts", 0, 0, b);
}

function wStsz(s: number[]): Uint8Array {
  const b = new Uint8Array(8 + s.length * 4);
  writeU32(b, 4, s.length);
  s.forEach((x, i) => writeU32(b, 8 + i * 4, x));
  return fullBox("stsz", 0, 0, b);
}

function wStsc(e: TrackInfo["stsc"]): Uint8Array {
  const b = new Uint8Array(4 + e.length * 12);
  writeU32(b, 0, e.length);
  e.forEach((x, i) => { writeU32(b, 4 + i * 12, x.firstChunk); writeU32(b, 8 + i * 12, x.samplesPerChunk); writeU32(b, 12 + i * 12, x.sdi); });
  return fullBox("stsc", 0, 0, b);
}

function wStco(o: number[]): Uint8Array {
  const b = new Uint8Array(4 + o.length * 4);
  writeU32(b, 0, o.length);
  o.forEach((x, i) => writeU32(b, 4 + i * 4, x));
  return fullBox("stco", 0, 0, b);
}

function wStss(s: number[]): Uint8Array {
  const b = new Uint8Array(4 + s.length * 4);
  writeU32(b, 0, s.length);
  s.forEach((x, i) => writeU32(b, 4 + i * 4, x));
  return fullBox("stss", 0, 0, b);
}

function wCtts(e: NonNullable<TrackInfo["ctts"]>): Uint8Array {
  const b = new Uint8Array(4 + e.length * 8);
  writeU32(b, 0, e.length);
  e.forEach((x, i) => { writeU32(b, 4 + i * 8, x.count); writeU32(b, 8 + i * 8, x.offset); });
  return fullBox("ctts", 0, 0, b);
}

function patchDur(raw: Uint8Array, dur: number, type: "mvhd" | "tkhd" | "mdhd"): Uint8Array {
  const p = new Uint8Array(raw);
  const v = p[8];
  const offsets: Record<string, [number, number]> = {
    mvhd: [24, 32], tkhd: [28, 36], mdhd: [24, 32],
  };
  const [v0off, v1off] = offsets[type];
  if (v === 0) writeU32(p, v0off, dur);
  else { writeU32(p, v1off, 0); writeU32(p, v1off + 4, dur); }
  return p;
}

function buildStbl(t: CombinedTrack, mdatStart: number): Uint8Array {
  const parts = [t.stsdRaw, wStts(t.stts), wStsz(t.stsz), wStsc(t.stsc), wStco(t.relOffsets.map(r => r + mdatStart))];
  if (t.stss) parts.push(wStss(t.stss));
  if (t.ctts) parts.push(wCtts(t.ctts));
  return makeBox("stbl", ...parts);
}

function buildMoov(tracks: CombinedTrack[], mvhdRaw: Uint8Array, mvhdTs: number, mdatStart: number): Uint8Array {
  const maxDur = tracks.reduce((m, t) => Math.max(m, Math.round(t.duration * mvhdTs / t.timescale)), 0);
  const traks = tracks.map(t => {
    const tkDur = Math.round(t.duration * mvhdTs / t.timescale);
    const stbl = buildStbl(t, mdatStart);
    const minf = makeBox("minf", t.mediaHeaderRaw, t.dinfRaw, stbl);
    const mdia = makeBox("mdia", patchDur(t.mdhdRaw, t.duration, "mdhd"), t.hdlrRaw, minf);
    return makeBox("trak", patchDur(t.tkhdRaw, tkDur, "tkhd"), mdia);
  });
  return makeBox("moov", patchDur(mvhdRaw, maxDur, "mvhd"), ...traks);
}

// ===== Main Concatenation =====

function concatMP4(f1: Uint8Array, f2: Uint8Array): Uint8Array {
  const b1 = parseBoxes(f1, 0, f1.length), b2 = parseBoxes(f2, 0, f2.length);
  const ftyp = b1.find(b => b.type === "ftyp")!;
  const ftypData = f1.slice(ftyp.offset, ftyp.offset + ftyp.size);
  const moov1 = b1.find(b => b.type === "moov")!, mdat1 = b1.find(b => b.type === "mdat")!;
  const moov2 = b2.find(b => b.type === "moov")!, mdat2 = b2.find(b => b.type === "mdat")!;

  const m1s = mdat1.offset + mdat1.headerSize, m1sz = mdat1.size - mdat1.headerSize;
  const m2s = mdat2.offset + mdat2.headerSize, m2sz = mdat2.size - mdat2.headerSize;

  const { tracks: t1, mvhdRaw, mvhdTimescale } = extractTracks(f1, moov1);
  const { tracks: t2 } = extractTracks(f2, moov2);
  const ct = combine(t1, t2, m1s, m1sz, m2s);

  // Combined mdat data
  const mdatData = new Uint8Array(m1sz + m2sz);
  mdatData.set(f1.subarray(m1s, m1s + m1sz), 0);
  mdatData.set(f2.subarray(m2s, m2s + m2sz), m1sz);

  // Two-pass: get moov size, then compute real offsets
  const dummy = buildMoov(ct, mvhdRaw, mvhdTimescale, 0);
  const mdatStart = ftypData.length + dummy.length + 8;
  const moov = buildMoov(ct, mvhdRaw, mvhdTimescale, mdatStart);

  // Assemble: ftyp + moov + mdat
  const mdatBox = new Uint8Array(8 + mdatData.length);
  writeU32(mdatBox, 0, 8 + mdatData.length);
  mdatBox[4] = 0x6d; mdatBox[5] = 0x64; mdatBox[6] = 0x61; mdatBox[7] = 0x74;
  mdatBox.set(mdatData, 8);

  const result = new Uint8Array(ftypData.length + moov.length + mdatBox.length);
  result.set(ftypData);
  result.set(moov, ftypData.length);
  result.set(mdatBox, ftypData.length + moov.length);
  return result;
}

// ===== Edge Function Handler =====

async function downloadVideo(url: string): Promise<Uint8Array> {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Download failed: ${url} [${resp.status}]`);
  return new Uint8Array(await resp.arrayBuffer());
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json();
    const { projectId, videoUrls } = body;
    if (!projectId) return new Response(JSON.stringify({ error: "Missing projectId" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(supabaseUrl, supabaseServiceKey);

    // ── Direct URL merge path (Grok split videos) ────────
    if (Array.isArray(videoUrls) && videoUrls.length === 2) {
      console.log(`[merge-video-scenes] Direct URL merge for project ${projectId}`);
      const [buf1, buf2] = await Promise.all(videoUrls.map(downloadVideo));
      console.log(`[merge-video-scenes] Downloaded parts: ${buf1.length} + ${buf2.length} bytes`);

      const merged = concatMP4(buf1, buf2);
      console.log(`[merge-video-scenes] Merged: ${merged.length} bytes`);

      const storagePath = `video-ads/${projectId}/grok-merged.mp4`;
      const { error: uploadError } = await sb.storage.from("landing-images").upload(storagePath, merged, {
        contentType: "video/mp4",
        upsert: true,
      });
      if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`);

      const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
      const mergedVideoUrl = urlData.publicUrl;

      const { data: freshProject } = await sb.from("projects").select("generated_images").eq("id", projectId).single();
      const images = ((freshProject?.generated_images as any[]) || []);
      if (images[0]) {
        images[0].videoUrl = mergedVideoUrl;
      } else {
        images.push({ url: "", videoUrl: mergedVideoUrl, type: "video_scene", sceneIndex: 0 });
      }

      await sb.from("projects").update({
        status: "done",
        generated_images: images,
        updated_at: new Date().toISOString(),
      }).eq("id", projectId);

      console.log(`[merge-video-scenes] Grok merge done for ${projectId}: ${mergedVideoUrl}`);
      return new Response(JSON.stringify({ success: true, mergedVideoUrl }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // ── Scene-based merge path (existing pipeline) ───────
    const { data: project } = await sb.from("projects").select("generated_images, text_content").eq("id", projectId).single();
    if (!project?.generated_images) return new Response(JSON.stringify({ error: "No scenes found" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const scenes = (project.generated_images as any[]).filter((s: any) => s?.videoUrl);
    if (scenes.length === 0) return new Response(JSON.stringify({ error: "No video scenes" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    if (scenes.length === 1) {
      const tc = (project.text_content || {}) as Record<string, any>;
      tc.mergedVideoUrl = scenes[0].videoUrl;
      await sb.from("projects").update({ text_content: tc, status: "ready", updated_at: new Date().toISOString() }).eq("id", projectId);
      return new Response(JSON.stringify({ success: true, mergedVideoUrl: scenes[0].videoUrl }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    console.log(`Merging ${scenes.length} scenes for project ${projectId}`);

    // Download all scene videos
    const buffers = await Promise.all(scenes.map((s: any) => downloadVideo(s.videoUrl)));
    console.log(`Downloaded ${buffers.length} videos, total ${buffers.reduce((s, b) => s + b.length, 0)} bytes`);

    // Concatenate MP4 files (supports 2+ by chaining)
    let merged = buffers[0];
    for (let i = 1; i < buffers.length; i++) {
      merged = concatMP4(merged, buffers[i]);
      console.log(`Concatenated scene ${i + 1}, result: ${merged.length} bytes`);
    }

    // Upload merged video
    const storagePath = `video-ads/${projectId}/merged-video.mp4`;
    const { error: uploadError } = await sb.storage.from("landing-images").upload(storagePath, merged, { contentType: "video/mp4", upsert: true });
    if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`);

    const { data: urlData } = sb.storage.from("landing-images").getPublicUrl(storagePath);
    const mergedVideoUrl = urlData.publicUrl;

    // Update project
    const tc = (project.text_content || {}) as Record<string, any>;
    tc.mergedVideoUrl = mergedVideoUrl;
    await sb.from("projects").update({ text_content: tc, status: "ready", updated_at: new Date().toISOString() }).eq("id", projectId);

    // ── Project ready email trigger ──
    try {
      const { data: proj2 } = await sb.from("projects").select("name, user_id").eq("id", projectId).single();
      if (proj2?.user_id) {
        const { data: op } = await sb.from("profiles").select("email").eq("id", proj2.user_id).single();
        if (op?.email) {
          const AK = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
          const er = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-transactional-email`, {
            method: "POST",
            headers: { Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`, apikey: AK, "Content-Type": "application/json" },
            body: JSON.stringify({ templateName: "project-ready", recipientEmail: op.email, idempotencyKey: `project-ready-${projectId}`, templateData: { projectName: proj2.name || "Your project", projectId } }),
          });
          if (!er.ok) { const t = await er.text().catch(() => ""); console.error("Project ready email error:", er.status, t); }
        }
      }
    } catch (_) {}

    console.log(`Merged video uploaded: ${mergedVideoUrl}`);
    return new Response(JSON.stringify({ success: true, mergedVideoUrl }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err) {
    console.error("merge-video-scenes error:", err);

    // Fallback: mark ready without merge so client can handle it
    try {
      const body = await req.clone().json().catch(() => ({}));
      if (body?.projectId) {
        const sb2 = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
        await sb2.from("projects").update({ status: "ready", updated_at: new Date().toISOString() }).eq("id", body.projectId);
        console.log(`Fallback: marked project ${body.projectId} as ready without merge`);
      }
    } catch (_) { /* ignore cleanup errors */ }

    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
