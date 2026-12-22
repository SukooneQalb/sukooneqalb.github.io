/* Sukoon-e-Qalb
   Reads the existing videos.json file and displays the newest lecture first.
   Keep videos.json in the same folder as index.html and app.js.
*/
(async function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const requiredIds = [
    "player-kicker", "now-playing-title", "player-poster", "play-button",
    "player-frame", "player-embed", "player-hint", "player-badge",
    "featured-series", "featured-title", "featured-sub", "series-nav",
    "series-sections", "episode-search"
  ];

  function showError(message) {
    const title = $("featured-title");
    if (title) title.textContent = message;
    console.error("Sukoon-e-Qalb:", message);
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function publishedTime(video) {
    const raw = video.publishedAt || video.published_at ||
      video.uploadDate || video.releaseDate || "";
    if (!raw) return NaN;
    const normalized = /^\d{8}$/.test(String(raw))
      ? `${String(raw).slice(0,4)}-${String(raw).slice(4,6)}-${String(raw).slice(6,8)}`
      : raw;
    const time = Date.parse(normalized);
    return Number.isFinite(time) ? time : NaN;
  }

  function videoId(video) {
    return video.id || video.videoId || "";
  }

  function videoThumbnail(video) {
    return video.thumbnail ||
      `https://i.ytimg.com/vi/${encodeURIComponent(videoId(video))}/hqdefault.jpg`;
  }

  function embedUrl(id, autoplay) {
    const params = new URLSearchParams({
      rel: "0", modestbranding: "1", playsinline: "1"
    });
    if (autoplay) params.set("autoplay", "1");
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?${params}`;
  }

  try {
    const response = await fetch("./videos.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`videos.json returned HTTP ${response.status}`);
    const data = await response.json();

    if (!Array.isArray(data.series) || !data.series.length) {
      throw new Error("The videos.json file does not contain a valid series list.");
    }
    if (requiredIds.some((id) => !$(id))) {
      throw new Error("Some expected website elements are missing. Keep the current index.html.");
    }

    const seriesList = data.series.filter(
      (series) => Array.isArray(series.videos) && series.videos.length
    );
    if (!seriesList.length) throw new Error("No videos were found in videos.json.");

    const mainSeries = seriesList.find((s) => s.role === "main") || seriesList[0];

    // Latest item in each playlist (playlist order is preserved in videos.json).
    const latestItems = seriesList.map((series) => ({
      series,
      video: series.videos.reduce((latest, candidate) => {
        const a = publishedTime(candidate);
        const b = publishedTime(latest);
        return Number.isFinite(a) && (!Number.isFinite(b) || a > b)
          ? candidate : latest;
      }, series.videos[0])
    }));

    // Compare actual publication dates when the JSON provides them.
    const datedLatest = latestItems
      .map((item) => ({ ...item, time: publishedTime(item.video) }))
      .filter((item) => Number.isFinite(item.time))
      .sort((a, b) => b.time - a.time);

    // Current JSON does not yet include publication dates. In that case,
    // preserve the existing site's main weekly series as the featured fallback.
    const featured = datedLatest.length
      ? datedLatest[0]
      : latestItems.find((item) => item.series.id === mainSeries.id) || latestItems[0];

    const els = {
      kicker: $("player-kicker"), nowTitle: $("now-playing-title"),
      poster: $("player-poster"), playBtn: $("play-button"),
      frame: $("player-frame"), embed: $("player-embed"),
      hint: $("player-hint"), badge: $("player-badge"),
      series: $("featured-series"), title: $("featured-title"),
      sub: $("featured-sub"), nav: $("series-nav"),
      sections: $("series-sections"), search: $("episode-search")
    };

    let currentVideoId = "";

    function stopPlayer() {
      els.frame.classList.remove("is-playing");
      els.embed.hidden = true;
      els.embed.innerHTML = "";
    }

    function startPlayer(id) {
      els.embed.hidden = false;
      els.embed.innerHTML =
        `<iframe src="${embedUrl(id, true)}" title="YouTube lecture player" ` +
        `allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" ` +
        `allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
      els.frame.classList.add("is-playing");
    }

    function setPlayer(series, video, autoplay) {
      const id = videoId(video);
      if (!id) return;
      currentVideoId = id;
      const isFeatured = series.id === featured.series.id &&
        id === videoId(featured.video);

      els.kicker.textContent = isFeatured
        ? (datedLatest.length ? "Latest lecture across all series" : "Latest weekly lecture")
        : "Now playing";
      els.nowTitle.textContent = series.title;
      els.series.textContent = series.title;
      els.title.textContent = video.title || "Untitled lecture";
      const meta = [];
      if (video.durationLabel) meta.push(video.durationLabel);
      if (video.position) meta.push(`Lecture ${video.position} of ${series.videos.length}`);
      if (isFeatured && datedLatest.length) meta.push("Newest upload");
      els.sub.textContent = meta.join(" · ");
      els.hint.textContent = series.title;
      els.badge.textContent = isFeatured
        ? (datedLatest.length ? "Latest across all series" : "Latest weekly lecture")
        : "Now playing";
      els.badge.classList.toggle("is-playing-other", !isFeatured);
      els.poster.src = videoThumbnail(video);
      els.poster.alt = video.title || "YouTube lecture";

      if (autoplay) startPlayer(id);
      else stopPlayer();

      document.querySelectorAll(".episode-card").forEach((card) => {
        const active = card.dataset.videoId === id &&
          card.dataset.seriesId === series.id;
        card.classList.toggle("active", active);
        card.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }

    function renderNavigation() {
      els.nav.innerHTML = "";
      seriesList.forEach((series) => {
        const link = document.createElement("a");
        link.href = `#${series.id}`;
        link.dataset.seriesId = series.id;
        if (series.role === "main") link.classList.add("is-main");
        const label = series.id === "positive-parenting"
          ? "Positive Parenting" : series.title;
        link.innerHTML = `${escapeHtml(label)} <span class="count">(${series.videos.length})</span>`;
        els.nav.appendChild(link);
      });
    }

    function renderSeries() {
      els.sections.innerHTML = "";
      seriesList.forEach((series) => {
        const section = document.createElement("section");
        section.className = "wrap series-section" +
          (series.role === "main" ? " main" : " secondary");
        section.id = series.id;
        section.setAttribute("aria-labelledby", `${series.id}-title`);

        const head = document.createElement("div");
        head.className = "series-head";
        const description = String(series.description || "").replace(/\s+/g, " ").trim();
        const shortDescription = description.length > 220
          ? description.slice(0, 210).replace(/\s+\S*$/, "") + "…" : description;

        head.innerHTML =
          `<p class="section-kicker">${series.role === "main" ? "Main series · weekly lectures" : "More from Sukoon-e-Qalb"}</p>` +
          `<div class="title-row"><h2 class="section-title" id="${escapeHtml(series.id)}-title">${escapeHtml(series.title)}</h2>` +
          `<p class="series-count">${series.videos.length} ${series.videos.length === 1 ? "lecture" : "lectures"}</p></div>` +
          (shortDescription ? `<p class="lede">${escapeHtml(shortDescription)}</p>` : "");

        const grid = document.createElement("div");
        grid.className = "episode-grid";
        grid.id = `${series.id}-grid`;

        const latestInSeries = latestItems.find((item) => item.series.id === series.id).video;
        // Videos are shown newest-first within each playlist.
        series.videos.slice().sort((a, b) => {
          const ta = publishedTime(a), tb = publishedTime(b);
          if (Number.isFinite(ta) && Number.isFinite(tb)) return tb - ta;
          return (Number(b.position) || 0) - (Number(a.position) || 0);
        }).forEach((video) => {
          const id = videoId(video);
          const isLatest = id === videoId(latestInSeries);
          const isOverall = isLatest && series.id === featured.series.id &&
            id === videoId(featured.video);
          const card = document.createElement("button");
          card.type = "button";
          card.className = "episode-card";
          card.dataset.seriesId = series.id;
          card.dataset.videoId = id;
          card.dataset.search = `${video.title || ""} ${series.title}`.toLowerCase();
          card.setAttribute("aria-pressed", "false");
          const tag = isOverall ? "Latest overall" : "Latest in series";
          card.innerHTML =
            `<div class="thumb">${isLatest ? `<span class="latest-tag">${tag}</span>` : ""}` +
            `<span class="now-tag" hidden>Now playing</span>` +
            `<img src="${escapeHtml(videoThumbnail(video))}" alt="" loading="lazy" width="480" height="360"></div>` +
            `<div class="card-body"><h3>${escapeHtml(video.title || "Untitled lecture")}</h3>` +
            `<p class="meta">${video.position ? `Lecture ${escapeHtml(video.position)}` : "Lecture"}` +
            `${video.durationLabel ? ` · ${escapeHtml(video.durationLabel)}` : ""}</p></div>`;
          card.addEventListener("click", () => {
            setPlayer(series, video, true);
            els.frame.scrollIntoView({ behavior: "smooth", block: "start" });
          });
          grid.appendChild(card);
        });

        const empty = document.createElement("p");
        empty.className = "no-results";
        empty.textContent = "No lectures in this series match that search.";
        section.append(head, grid, empty);
        els.sections.appendChild(section);
      });
    }

    els.playBtn.addEventListener("click", () => {
      if (currentVideoId) startPlayer(currentVideoId);
    });

    els.search.addEventListener("input", () => {
      const query = els.search.value.trim().toLowerCase();
      document.querySelectorAll(".series-section").forEach((section) => {
        let visible = 0;
        section.querySelectorAll(".episode-card").forEach((card) => {
          const match = !query || card.dataset.search.includes(query);
          card.style.display = match ? "" : "none";
          if (match) visible++;
        });
        section.querySelector(".no-results").style.display = visible ? "none" : "block";
      });
    });

    renderNavigation();
    renderSeries();
    setPlayer(featured.series, featured.video, false);

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          els.nav.querySelectorAll("a").forEach((link) => {
            link.classList.toggle("is-active", link.dataset.seriesId === entry.target.id);
          });
        });
      }, { rootMargin: "-40% 0px -50% 0px" });
      document.querySelectorAll(".series-section").forEach((section) => observer.observe(section));
    }

    if (location.hash) {
      const target = document.querySelector(location.hash);
      if (target) requestAnimationFrame(() => target.scrollIntoView());
    }
  } catch (error) {
    showError(`Unable to load lectures: ${error.message}. Please check videos.json.`);
  }
})();
