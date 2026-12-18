import {
  checkRateLimit,
  createAdminClient,
  isAllowedOrigin,
  jsonResponse,
  optionsResponse,
} from "../_shared/http.ts";

const CACHE_TTL_MS = 15 * 60 * 1000;
const UPSTREAM_TIMEOUT_MS = 8000;

type FeedJob = {
  id: string;
  position: string;
  company: string;
  location: string;
  description: string;
  tags: string[];
  url: string;
  sourceName?: string;
  sourceUrl?: string;
};

function cleanText(value: unknown, maxLength: number) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFeedJob(value: unknown): value is FeedJob {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.position === "string" &&
    typeof value.company === "string" &&
    typeof value.location === "string" &&
    typeof value.description === "string" &&
    Array.isArray(value.tags) &&
    value.tags.every((tag) => typeof tag === "string") &&
    typeof value.url === "string";
}

function normalizeRemoteOkJobs(payload: unknown[]): FeedJob[] {
  return payload.slice(1)
    .filter(isRecord)
    .filter((job) => typeof job.position === "string")
    .map((job) => {
      const tags = Array.isArray(job.tags)
        ? job.tags.filter((tag) => typeof tag === "string").slice(0, 6).map((tag) => cleanText(tag, 40))
        : [];
      let url = "https://remoteok.com";
      try {
        const candidate = new URL(String(job.url || job.apply_url || ""));
        if (candidate.protocol === "https:" || candidate.protocol === "http:") {
          url = candidate.href;
        }
      } catch {
        url = "https://remoteok.com";
      }

      return {
        id: cleanText(job.slug || job.id || "", 160),
        position: cleanText(job.position, 160),
        company: cleanText(job.company || "Company", 120),
        location: cleanText(job.location || "Remote", 160),
        description: cleanText(job.description || "", 2000),
        tags,
        url,
        sourceName: "RemoteOK",
        sourceUrl: url,
      };
    })
    .filter((job) => job.id && job.position);
}

function stringList(value: unknown) {
  const values = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  return values
    .filter((item): item is string => typeof item === "string")
    .map((item) => cleanText(item, 40))
    .filter(Boolean);
}

function normalizeJobicyJobs(payload: unknown): FeedJob[] {
  if (!isRecord(payload) || !Array.isArray(payload.jobs)) {
    throw new Error("Jobicy returned an unexpected response.");
  }
  return payload.jobs
    .filter(isRecord)
    .filter((job) => typeof job.jobTitle === "string" && job.jobTitle.trim())
    .map((job) => {
      const tags = [
        ...stringList(job.jobIndustry),
        ...stringList(job.jobType),
        ...stringList(job.jobLevel),
      ].slice(0, 6);
      let url = "";
      try {
        const candidate = new URL(String(job.url || ""));
        if (
          candidate.protocol === "https:" &&
          (candidate.hostname === "jobicy.com" || candidate.hostname.endsWith(".jobicy.com"))
        ) {
          url = candidate.href;
        }
      } catch {
        url = "";
      }

      return {
        id: `jobicy:${cleanText(job.id, 145)}`,
        position: cleanText(job.jobTitle, 160),
        company: cleanText(job.companyName || "Company", 120),
        location: cleanText(job.jobGeo || "Remote (check eligibility)", 160),
        description: cleanText(job.jobExcerpt || job.jobDescription || "", 2000),
        tags,
        url,
        sourceName: "Jobicy",
        sourceUrl: url,
      };
    })
    .filter((job) => job.id !== "jobicy:" && job.position && job.url);
}

async function fetchJson(url: string, sourceName: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "AccentiaProTechIT/1.0 job-feed-cache" },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`${sourceName} returned HTTP ${response.status}.`);
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function sourceNameOf(job: FeedJob) {
  return job.sourceName === "Jobicy" ? "Jobicy" : "RemoteOK";
}

async function loadHiddenExternalJobIds(admin: ReturnType<typeof createAdminClient>) {
  const { data, error } = await admin
    .from("external_job_feed_hidden")
    .select("external_job_id")
    .eq("feed_key", "remoteok");
  if (error) throw new Error(`Could not load hidden job IDs: ${error.message}`);
  return new Set((data || []).map((row) => row.external_job_id));
}

async function refreshFeedCache(
  admin: ReturnType<typeof createAdminClient>,
  previousPayload: unknown,
) {
  try {
    const [remoteOkResult, jobicyResult] = await Promise.allSettled([
      fetchJson("https://remoteok.com/api", "RemoteOK").then((payload) => {
        if (!Array.isArray(payload)) throw new Error("RemoteOK returned an unexpected response.");
        return normalizeRemoteOkJobs(payload);
      }),
      fetchJson("https://jobicy.com/api/jobs?count=100", "Jobicy").then(normalizeJobicyJobs),
    ]);
    const sourceResults = [
      { sourceName: "RemoteOK", result: remoteOkResult },
      { sourceName: "Jobicy", result: jobicyResult },
    ];
    if (sourceResults.every(({ result }) => result.status === "rejected")) {
      throw new Error("All external job sources are currently unavailable.");
    }

    const cachedBySource = new Map<string, FeedJob[]>();
    if (Array.isArray(previousPayload)) {
      for (const job of previousPayload.filter(isFeedJob)) {
        const sourceName = sourceNameOf(job);
        const cached = cachedBySource.get(sourceName) || [];
        cached.push(job);
        cachedBySource.set(sourceName, cached);
      }
    }
    const sourceErrors: string[] = [];
    const fetchedJobs = sourceResults.flatMap(({ sourceName, result }) => {
      if (result.status === "fulfilled") return result.value.slice(0, 50);
      sourceErrors.push(sourceName);
      console.error(
        `${sourceName} refresh failed; retaining cached listings.`,
        result.reason instanceof Error ? result.reason.message : "Unknown error",
      );
      return cachedBySource.get(sourceName) || [];
    });

    const hiddenIds = await loadHiddenExternalJobIds(admin);
    const jobs = fetchedJobs.filter((job) => !hiddenIds.has(job.id));
    const fetchedAt = new Date().toISOString();
    const { error } = await admin
      .from("external_job_feed_cache")
      .update({ payload: jobs, fetched_at: fetchedAt, refresh_lock_until: null })
      .eq("feed_key", "remoteok");
    if (error) throw new Error(`Could not save the refreshed job feed: ${error.message}`);
    return { jobs, fetchedAt, sourceErrors };
  } catch (error) {
    const { error: releaseError } = await admin
      .from("external_job_feed_cache")
      .update({ refresh_lock_until: null })
      .eq("feed_key", "remoteok");
    if (releaseError) console.error("Could not release the job-feed refresh lock.");
    throw error;
  }
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return optionsResponse(request);
  if (!isAllowedOrigin(request)) {
    return jsonResponse(request, 403, { error: "Origin is not allowed." });
  }
  if (request.method !== "GET") {
    return jsonResponse(request, 405, { error: "Use GET to request the job feed." });
  }
  const forceRefresh = new URL(request.url).searchParams.get("refresh") === "1";

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
    const withinLimit = await checkRateLimit(admin, request, "jobs-feed", 60, 600);
    if (!withinLimit) {
      return jsonResponse(request, 429, { error: "Too many job-feed requests. Try again shortly." });
    }

    const { data: cached, error: cacheError } = await admin
      .from("external_job_feed_cache")
      .select("payload,fetched_at,refresh_lock_until")
      .eq("feed_key", "remoteok")
      .single();
    if (cacheError) throw new Error(`Could not read the job-feed cache: ${cacheError.message}`);

    const hiddenIds = await loadHiddenExternalJobIds(admin);
    const cachedJobs = Array.isArray(cached.payload)
      ? cached.payload.filter((job) =>
        isRecord(job) && typeof job.id === "string" && !hiddenIds.has(job.id)
      )
      : [];
    const age = cached.fetched_at ? Date.now() - Date.parse(cached.fetched_at) : Infinity;
    if (!forceRefresh && age >= 0 && age < CACHE_TTL_MS) {
      return jsonResponse(request, 200, {
        jobs: cachedJobs,
        fetchedAt: cached.fetched_at,
        stale: false,
      }, "public, max-age=60");
    }

    const { data: claimed, error: claimError } = await admin.rpc(
      "claim_accentia_job_feed_refresh",
      { p_lock_seconds: 30 },
    );
    if (claimError) throw new Error(`Could not claim a job-feed refresh: ${claimError.message}`);
    if (!claimed) {
      if (cached.fetched_at) {
        return jsonResponse(request, 200, {
          jobs: cachedJobs,
          fetchedAt: cached.fetched_at,
          stale: true,
          refreshInProgress: true,
        }, forceRefresh ? "no-store" : "public, max-age=30");
      }
      return jsonResponse(request, 503, { error: "The job feed is refreshing. Try again shortly." });
    }

    if (cached.fetched_at) {
      if (forceRefresh) {
        try {
          const refreshed = await refreshFeedCache(admin, cached.payload);
          return jsonResponse(request, 200, { ...refreshed, stale: false }, "no-store");
        } catch (error) {
          console.error("Manual job-feed refresh failed:", error instanceof Error ? error.message : "Unknown error");
          return jsonResponse(request, 502, { error: "Could not refresh the external job feed." });
        }
      }

      const runtime = globalThis as typeof globalThis & {
        EdgeRuntime?: { waitUntil: (promise: Promise<unknown>) => void };
      };
      const refresh = refreshFeedCache(admin, cached.payload);
      if (runtime.EdgeRuntime) {
        runtime.EdgeRuntime.waitUntil(refresh.catch((error) => {
          console.error("Background job-feed refresh failed:", error instanceof Error ? error.message : "Unknown error");
        }));
        return jsonResponse(request, 200, {
          jobs: cachedJobs,
          fetchedAt: cached.fetched_at,
          stale: true,
        }, "public, max-age=30");
      }
      try {
        const refreshed = await refresh;
        return jsonResponse(request, 200, { ...refreshed, stale: false }, "public, max-age=60");
      } catch {
        console.error("Remote job feed refresh failed; serving the cached copy.");
        return jsonResponse(request, 200, {
          jobs: cachedJobs,
          fetchedAt: cached.fetched_at,
          stale: true,
        }, "public, max-age=30");
      }
    }

    try {
      const refreshed = await refreshFeedCache(admin, cached.payload);
      return jsonResponse(request, 200, { ...refreshed, stale: false }, "public, max-age=60");
    } catch (error) {
      console.error("Remote job feed refresh failed:", error instanceof Error ? error.message : "Unknown error");
      return jsonResponse(request, 502, { error: "The external job feed is temporarily unavailable." });
    }
  } catch (error) {
    console.error("Accentia jobs-feed function failed:", error instanceof Error ? error.message : "Unknown error");
    return jsonResponse(request, 500, { error: "Could not load the external job feed." });
  }
});
