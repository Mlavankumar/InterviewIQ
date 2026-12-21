import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth";
import { extractTextFromFile } from "@/lib/resumeExtract";
import { parseResume } from "@/lib/ai/resumeParser";
import { handleApiError, tooManyRequests } from "@/lib/apiError";
import { rateLimit, LIMITS } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED_EXTS = ["pdf", "docx"];

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId();

    // Keyed by user, not IP: each upload costs one AI parse call.
    const rl = rateLimit(`resume:${userId}`, LIMITS.resumeUpload.limit, LIMITS.resumeUpload.windowMs);
    if (!rl.ok) return tooManyRequests(rl);

    const form = await req.formData();
    const file = form.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!ACCEPTED_EXTS.includes(ext)) {
      return NextResponse.json({ error: "Only .pdf and .docx files are supported" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "File must be under 10 MB" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const rawText = await extractTextFromFile(buffer, file.name);

    if (!rawText.trim()) {
      return NextResponse.json({ error: "Could not extract any text from this file" }, { status: 400 });
    }

    /*
     * Parse BEFORE writing anything.
     *
     * The original order was: create the Resume row, then call the AI parser,
     * then upsert the CandidateProfile — with no transaction. When the parser
     * failed (no API key, rate limit, malformed response) the Resume row was
     * already committed and no profile ever followed, leaving a resume that
     * the rest of the app treats as absent. That is exactly the state the
     * shipped database was in: 3 resumes, 0 candidate profiles.
     *
     * Parsing first means a parse failure writes nothing at all, and the two
     * rows that must agree are committed together.
     */
    const parsed = await parseResume(rawText);

    await prisma.$transaction([
      prisma.resume.create({ data: { userId, fileName: file.name, rawText } }),
      prisma.candidateProfile.upsert({
      where: { userId },
      create: {
        userId,
        name: parsed.name,
        summary: parsed.summary,
        educationJson: JSON.stringify(parsed.education),
        experienceJson: JSON.stringify(parsed.experience),
        skillsJson: JSON.stringify(parsed.skills),
        projectsJson: JSON.stringify(parsed.projects),
        certsJson: JSON.stringify(parsed.certifications),
      },
      update: {
        name: parsed.name,
        summary: parsed.summary,
        educationJson: JSON.stringify(parsed.education),
        experienceJson: JSON.stringify(parsed.experience),
        skillsJson: JSON.stringify(parsed.skills),
        projectsJson: JSON.stringify(parsed.projects),
        certsJson: JSON.stringify(parsed.certifications),
      },
      }),
    ]);

    return NextResponse.json({ profile: parsed });
  } catch (err) {
    return handleApiError(err);
  }
}
