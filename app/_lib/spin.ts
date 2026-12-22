// Filters of the random picker. TMDB numbers some genres differently for TV, and has no TV id for others.
export const SPIN_GENRES: Record<string, { movie: number; tv?: number }> = {
  Action: { movie: 28, tv: 10759 }, Comedy: { movie: 35, tv: 35 }, Horror: { movie: 27 }, "Sci-Fi": { movie: 878, tv: 10765 },
  Romance: { movie: 10749 }, Thriller: { movie: 53 }, Animation: { movie: 16, tv: 16 }, Drama: { movie: 18, tv: 18 }, Family: { movie: 10751, tv: 10751 },
};
export const SPIN_ERAS: Record<string, [from: string, to: string]> = {
  "2020+": ["2020-01-01", "2099-12-31"], "2010s": ["2010-01-01", "2019-12-31"],
  "2000s": ["2000-01-01", "2009-12-31"], "Before 2000": ["1900-01-01", "1999-12-31"],
};
