import { NextRequest, NextResponse } from "next/server";
import { getSessionFromCookies } from "@/app/lib/session";
import { pushArtCommitsToGitHub, type CommitEntry } from "@/app/lib/gitPack";

interface GitHubCommitItem {
  commit?: {
    author?: { date?: string };
    committer?: { date?: string };
  };
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  const reqOrigin = new URL(req.url).origin;
  if (origin && origin !== reqOrigin) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json(
      { error: "Not authenticated with GitHub. Please sign in first." },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const mode: "year" | "all" = body.mode === "all" ? "all" : "year";
    const year = Number(body.year) || new Date().getFullYear();
    const repoName = String(body.repoName || "my-github-art")
      .replace(/[^a-zA-Z0-9._-]/g, "")
      .slice(0, 80);

    if (
      !repoName ||
      repoName.includes("..") ||
      repoName.startsWith(".") ||
      repoName.startsWith("-")
    ) {
      return NextResponse.json(
        { error: "Invalid repository name." },
        { status: 400 }
      );
    }

    const ghHeaders = {
      Authorization: `Bearer ${session.token}`,
      Accept: "application/vnd.github+json",
    };

    const repoCheck = await fetch(
      `https://api.github.com/repos/${session.login}/${repoName}`,
      { headers: ghHeaders }
    );

    if (repoCheck.status === 404) {
      return NextResponse.json(
        { error: `Repository '${repoName}' does not exist yet.` },
        { status: 404 }
      );
    }
    if (!repoCheck.ok) {
      return NextResponse.json(
        { error: "Could not access repository on GitHub." },
        { status: repoCheck.status }
      );
    }

    let removedCommits = 0;
    let remainingPlan: CommitEntry[] = [];
    let remainingTotal = 0;

    if (mode === "year") {
      const yearPrefix = `${year}-`;
      const dateCounts = new Map<string, number>();

      for (let page = 1; page <= 50; page++) {
        const res = await fetch(
          `https://api.github.com/repos/${session.login}/${repoName}/commits?sha=main&per_page=100&page=${page}`,
          { headers: ghHeaders }
        );

        if (res.status === 409) {
          // Empty repository
          break;
        }
        if (!res.ok) {
          return NextResponse.json(
            { error: `Failed to read commits from '${repoName}'.` },
            { status: res.status }
          );
        }

        const items = (await res.json()) as GitHubCommitItem[];
        if (!Array.isArray(items) || items.length === 0) break;

        for (const item of items) {
          const rawDate =
            item.commit?.author?.date || item.commit?.committer?.date || "";
          const day = rawDate.slice(0, 10);
          if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;

          if (day.startsWith(yearPrefix)) {
            removedCommits++;
          } else {
            dateCounts.set(day, (dateCounts.get(day) || 0) + 1);
            remainingTotal++;
          }
        }

        if (items.length < 100) break;
      }

      if (removedCommits === 0) {
        return NextResponse.json({
          ok: true,
          mode,
          year,
          removedCommits: 0,
          remainingCommits: remainingTotal,
          repoUrl: `https://github.com/${session.login}/${repoName}`,
          profileUrl: `https://github.com/${session.login}?tab=overview&from=${year}-01-01&to=${year}-12-31`,
        });
      }

      remainingPlan = Array.from(dateCounts.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, count]) => ({ date, count }));
    }

    // If clearing all or no commits remain after filtering, leave 1 clean commit dated today
    if (remainingPlan.length === 0) {
      const today = new Date().toISOString().slice(0, 10);
      remainingPlan = [{ date: today, count: 1 }];
      remainingTotal = 1;
    }

    await pushArtCommitsToGitHub({
      owner: session.login,
      repo: repoName,
      token: session.token,
      authorName: session.name || session.login,
      authorEmail: session.email,
      plan: remainingPlan,
      force: true,
    });

    return NextResponse.json({
      ok: true,
      mode,
      year,
      removedCommits,
      remainingCommits: remainingTotal,
      repoUrl: `https://github.com/${session.login}/${repoName}`,
      profileUrl: `https://github.com/${session.login}?tab=overview&from=${year}-01-01&to=${year}-12-31`,
    });
  } catch (err: unknown) {
    console.error("Clear repo error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to clear commits" },
      { status: 500 }
    );
  }
}
