import { searchDecks } from "./deckSearch";
import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type CSSProperties,
  type Ref,
} from "react";
import {
  Terminal,
  Target,
  ChartSpline,
  Scale,
  Calculator,
  Atom,
  HeartPulse,
  Landmark,
  PenLine,
  ContactRound,
  Dna,
  FlaskConical,
  ChartNoAxesColumn,
  Brain,
  TrendingUp,
  Radical,
  Orbit,
  Feather,
  Braces,
  Layers,
  Search,
  ArrowUpRight,
  Users,
  Flame,
  Star,
  Plus,
  ArrowDown,
  LibraryBig,
  type LucideIcon,
} from "lucide-react";
type Deck = {
  id: string;
  title: string;
  count: number;
  subject: string;
  players?: number;
};
const subjects: Record<string, [LucideIcon, string, string, string]> = {
  Programming: [Terminal, "#c8f7ea", "#135841", "Technology"],
  Marketing: [Target, "#ffd9cb", "#8d321b", "Business"],
  Macroeconomics: [ChartSpline, "#c6e4ff", "#144c80", "Social science"],
  "American Government": [Scale, "#e4deff", "#503797", "Social science"],
  "College Algebra": [Calculator, "#d7e6ff", "#254e9b", "Math"],
  Physics: [Atom, "#d0f3f8", "#12556c", "Science"],
  "Anatomy & Physiology": [HeartPulse, "#ffd7dd", "#912543", "Science"],
  Sociology: [ContactRound, "#e4dcff", "#592c9c", "Social science"],
  "Financial Accounting": [Landmark, "#d4f2ce", "#23592c", "Business"],
  Composition: [PenLine, "#ffebbc", "#783e0a", "Humanities"],
  Biology: [Dna, "#bdf3db", "#0a674f", "Science"],
  Calculus: [Radical, "#e0d8ff", "#5634b7", "Math"],
  Chemistry: [FlaskConical, "#ffd6bc", "#a63f1d", "Science"],
  Astronomy: [Orbit, "#d5e2ff", "#284f9b", "Science"],
  Statistics: [ChartNoAxesColumn, "#ffe7a4", "#815109", "Math"],
  Economics: [TrendingUp, "#c3eeff", "#125876", "Social science"],
  Psychology: [Brain, "#ffd7ea", "#9c2961", "Social science"],
  Computing: [Braces, "#d2f2cc", "#25622d", "Technology"],
  Literature: [Feather, "#ffe5be", "#803d18", "Humanities"],
  "My notes": [Layers, "#e1defc", "#59379c", "My decks"],
};
function PlayerCount({ players }: { players?: number }) {
  if (!players) return null;
  return (
    <span
      className="inline-flex items-center gap-1 align-middle"
      title="Players in completed games. Repeat players count once."
    >
      <Users size={15} aria-hidden="true" />
      {players} {players === 1 ? "player" : "players"} total
    </span>
  );
}
export function DeckBanner({ deck }: { deck: Deck }) {
  const [Icon, bg, ink] = subjects[deck.subject] ?? subjects["My notes"];
  return (
    <div className="deckBanner">
      <div>
        <small>{deck.subject}</small>
        <h2>{deck.title}</h2>
        <span>
          {deck.count} in bank {"\u00b7"} 7 per round{" "}
          <PlayerCount players={deck.players} />
        </span>
      </div>
      <div className="badgeArt" style={{ backgroundColor: bg, color: ink }}>
        <Icon strokeWidth={1.6} />
      </div>
    </div>
  );
}
function Knight({ flip = false }: { flip?: boolean }) {
  const hue = flip ? "#c5fc69" : "#b49aff",
    shade = flip ? "#76ba33" : "#7854e5";
  return (
    <g
      transform={flip ? "translate(500 0) scale(-1 1)" : ""}
      stroke="#191639"
      strokeWidth="5"
      strokeLinejoin="round"
    >
      <path
        fill={shade}
        d="M125 112 Q103 63 50 102 Q25 122 1 103 Q30 109 42 74 Q65 20 124 47 L112 32 Q161 53 145 103Z"
      />
      <path fill={hue} stroke="none" d="M33 95Q77 15 129 77 Q88 52 33 95" />
      <path fill={hue} d="M111 105L104 83L142 75L153 99Z" />
      <path fill={shade} d="M33 296Q52 217 127 203L164 216L196 296Z" />
      <path fill={hue} d="M29 296L57 239L111 221L158 259L126 296Z" />
      <path fill="#25234b" d="M99 187L84 226L163 254L179 192Z" />
      <path
        fill={hue}
        d="M71 158Q71 100 128 92Q186 81 207 151L194 198L123 216L77 192Z"
      />
      <path
        fill="white"
        stroke="none"
        opacity=".6"
        d="M85 142Q97 99 152 102Q105 111 85 142"
      />
      <path fill={shade} d="M148 92L166 85L203 148L180 143Z" />
      <path fill="#232042" d="M117 136L222 151L206 187L131 187Z" />
      <path fill="#fff" stroke="none" d="M151 151L201 161Q159 179 151 151" />
      <path fill={hue} d="M115 138L144 179L210 172L218 204L169 237L106 200Z" />
      <path fill={shade} stroke="none" d="M145 184L164 229L112 198L118 153Z" />
      <circle cx="113" cy="156" r="12" fill={shade} />
      <path
        d="M161 191L169 214M177 188L184 207M193 186L198 198"
        strokeLinecap="round"
      />
      <path fill="white" stroke="none" d="M61 245L107 230L124 243L102 239Z" />
    </g>
  );
}
function Arena() {
  return (
    <svg className="arena" viewBox="0 0 500 290" aria-hidden="true">
      <defs>
        <pattern id="dots" width="9" height="9" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.4" fill="#fff" opacity=".25" />
        </pattern>
      </defs>
      <circle cx="250" cy="200" r="183" fill="url(#dots)" />
      <circle cx="250" cy="200" r="173" stroke="#ffffff33" fill="none" />
      <circle cx="250" cy="200" r="146" fill="#ffffff0f" />
      <Knight />
      <Knight flip />
      <path fill="#fffbd1" d="M280 30L224 136H248L226 229L281 116H256Z" />
      {[
        [48, 172],
        [195, 47],
        [306, 83],
        [442, 191],
        [380, 30],
        [99, 20],
      ].map(([x, y], i) => (
        <path
          key={x}
          transform={
            "translate(" + x + " " + y + ") scale(" + (i % 2 ? 0.6 : 1) + ")"
          }
          fill="#fff"
          d="M0 -14Q1 -1 11 0Q1 1 0 14Q-1 1 -11 0Q-1 -1 0 -14"
        />
      ))}
    </svg>
  );
}
function Tile({
  d,
  open,
  feature,
  favorite,
}: {
  d: Deck;
  open: () => void;
  feature?: boolean;
  favorite: boolean;
}) {
  const [Icon, bg, ink] = subjects[d.subject] ?? subjects["My notes"];
  return (
    <button
      data-deck={d.id}
      aria-description={favorite ? "Favorite on this browser" : undefined}
      className={feature ? "tile featured" : "tile compact"}
      style={{ "--tint": bg, "--ink": ink } as CSSProperties}
      onClick={open}
    >
      <div className="cover">
        <Icon strokeWidth={1.65} />
      </div>
      <div className="tileBody">
        <small>
          {favorite && (
            <Star
              aria-hidden="true"
              size={14}
              fill="currentColor"
              className="inline-block align-text-bottom mr-1"
            />
          )}
          {d.subject}
        </small>
        <h3>{d.title}</h3>
        <div className="meta">
          {d.count} questions <PlayerCount players={d.players} />
        </div>
      </div>
      <ArrowUpRight size={19} className="corner" />
    </button>
  );
}
export type LibraryPosition = {
  query: string;
  group: string;
  id: string;
  featured: boolean;
  sort?: string;
};
export function Library<T extends Deck>({
  ref,
  decks,
  favorites,
  position,
  choose,
  create,
  play,
}: {
  ref?: Ref<LibraryPosition>;
  decks: T[];
  favorites: string[];
  position?: LibraryPosition;
  choose: (d: T, position: LibraryPosition) => void;
  create: (origin: LibraryPosition, fromPersonal: boolean) => void;
  play: React.ReactNode;
}) {
  const [sort, setSort] = useState(position?.sort ?? "Default order");
  const hasFavorites = decks.some((d) => favorites.includes(d.id));
  const [query, Q] = useState(position?.query ?? ""),
    [group, G] = useState(
      position?.group === "Favorites" && !hasFavorites
        ? "All"
        : (position?.group ?? "All"),
    );
  useEffect(() => {
    if (group === "Favorites" && !hasFavorites) G("All");
    if (sort === "Favorites first" && !hasFavorites) setSort("Default order");
  }, [group, hasFavorites, sort]);
  const search = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!position?.id) return;
    const tiles = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button.tile[data-deck]"),
    );
    const target =
      tiles.find(
        (tile) =>
          tile.dataset.deck === position.id &&
          tile.classList.contains("featured") === position.featured,
      ) ?? search.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "center" });
  }, [position]);
  function open(d: T, featured = false) {
    choose(d, { query, group, id: d.id, featured, sort });
  }
  const filters = { query, group, sort, id: "", featured: false };
  useImperativeHandle(ref, () => filters);
  function newDeck(fromPersonal: boolean) {
    create(filters, fromPersonal);
  }
  function navigateShelf(e: React.KeyboardEvent<HTMLDivElement>) {
    if (
      e.defaultPrevented ||
      e.nativeEvent.isComposing ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.shiftKey ||
      ![
        "ArrowLeft",
        "ArrowRight",
        "ArrowDown",
        "ArrowUp",
        "Home",
        "End",
      ].includes(e.key)
    )
      return;
    const tiles = Array.from(
      e.currentTarget.querySelectorAll<HTMLButtonElement>("button.tile"),
    );
    const index = tiles.indexOf(e.target as HTMLButtonElement);
    if (index < 0) return;
    e.preventDefault();
    // Read the actual layout so zoom and viewport changes follow the visible rows.
    const columns = getComputedStyle(e.currentTarget).gridTemplateColumns.split(
      " ",
    ).length;
    const last = tiles.length - 1;
    if (e.key === "ArrowUp" && index < columns) {
      if (library.current?.contains(e.currentTarget)) search.current?.focus();
      return;
    }
    if (
      e.key === "ArrowDown" &&
      Math.floor(index / columns) === Math.floor(last / columns)
    )
      return;
    const next = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index - columns,
      ArrowDown: index + columns,
      Home: 0,
      End: last,
    }[e.key];
    if (next !== undefined) tiles[Math.max(0, Math.min(last, next))]?.focus();
  }
  const popular = decks
    .filter((d) => (d.players ?? 0) >= 2)
    .sort((a, b) => b.players! - a.players!);
  const trending = popular.length >= 3;
  const picks = trending
    ? popular.slice(0, 3)
    : decks
        .filter((d) => ["Biology", "Calculus", "Chemistry"].includes(d.id))
        .reverse();

  const matching = searchDecks(decks, query);
  const list = matching.filter(
    (d) =>
      group === "All" ||
      (group === "Favorites"
        ? favorites.includes(d.id)
        : subjects[d.subject]?.[3] === group),
  );
  if (sort === "Most players")
    list.sort((a, b) => (b.players ?? 0) - (a.players ?? 0));
  if (sort === "Favorites first")
    list.sort(
      (a, b) =>
        Number(favorites.includes(b.id)) - Number(favorites.includes(a.id)),
    );
  if (sort === "Subject A–Z")
    list.sort(
      (a, b) =>
        a.subject.localeCompare(b.subject) || a.title.localeCompare(b.title),
    );
  const searching = !!query.trim();
  const outside = searching && matching.length > list.length;
  const emptyPersonal = group === "My decks" && !searching && !list.length;
  return (
    <>
      <div className="playLayout">
        <section className="hero">
          <div className="intro">
            <small>7 questions &nbsp; / &nbsp; up to 16 players</small>
            <h1>
              Study together.
              <br />
              <i>Play to win.</i>
            </h1>
            <p>Practice solo, duel a friend or join a live Knockout.</p>
            <button className="primary" onClick={() => newDeck(false)}>
              <Plus size={19} />
              New deck
            </button>
            <a
              href="#library"
              onClick={(e) => {
                e.preventDefault();
                G("All");
                Q("");
                search.current?.focus({ preventScroll: true });
                library.current?.scrollIntoView();
              }}
            >
              Browse all <ArrowDown size={17} />
            </a>
          </div>
          <Arena />
        </section>
        {play}
      </div>
      {picks.length > 0 && (
        <>
          <h2 className="titleRow">
            <Flame />
            {trending ? "Popular decks" : "Featured decks"}
          </h2>
          <div
            className="shelf"
            onKeyDown={(e) => {
              if (
                e.key === "Escape" &&
                !e.nativeEvent.isComposing &&
                !e.defaultPrevented
              ) {
                e.preventDefault();
                search.current?.focus();
              } else navigateShelf(e);
            }}
          >
            {picks.map((d) => (
              <Tile
                key={d.id}
                d={d}
                feature
                favorite={favorites.includes(d.id)}
                open={() => open(d, true)}
              />
            ))}
          </div>
        </>
      )}
      <div
        id="library"
        ref={library}
        onKeyDown={(e) => {
          if (
            e.key === "Escape" &&
            e.target !== search.current &&
            !e.nativeEvent.isComposing &&
            !e.defaultPrevented
          ) {
            e.preventDefault();
            search.current?.focus();
          }
        }}
      >
        <div className="tools">
          <h2 className="titleRow">
            <LibraryBig />
            Deck library
          </h2>
          <label className="search">
            <Search size={18} />
            <input
              ref={search}
              type="search"
              aria-label="Search decks"
              placeholder="Search decks"
              enterKeyHint="search"
              aria-describedby="deckSearchKeys"
              onKeyDown={(e) => {
                if (
                  e.key === "Escape" &&
                  !e.nativeEvent.isComposing &&
                  !e.defaultPrevented
                ) {
                  e.preventDefault();
                  if (e.repeat) return;
                  if (query) Q("");
                  else document.getElementById("dailyStart")?.focus();
                  return;
                }
                if (
                  !["Enter", "ArrowDown", "ArrowUp"].includes(e.key) ||
                  e.altKey ||
                  e.ctrlKey ||
                  e.metaKey ||
                  e.shiftKey ||
                  e.nativeEvent.isComposing ||
                  e.repeat ||
                  e.defaultPrevented
                )
                  return;
                e.preventDefault();
                const targets =
                  library.current?.querySelectorAll<HTMLButtonElement>(
                    list.length
                      ? ".shelf button.tile"
                      : ".libraryMatches button",
                  );
                if (targets?.length)
                  targets[
                    e.key === "ArrowUp" && list.length ? targets.length - 1 : 0
                  ].focus();
              }}
              value={query}
              onChange={(e) => Q(e.target.value)}
            />
          </label>
        </div>
        <span id="deckSearchKeys" className="sr-only">
          Press Enter or Down for the first result or filter action, or Up for
          the last result. Press Escape there to return to search. Use arrow
          keys to move between decks or Home and End to jump to the first and
          last. In search, Escape clears the text. With empty search, Escape
          returns to Quick play.
        </span>
        <div className="filters">
          {[
            "All",
            ...(hasFavorites ? ["Favorites"] : []),
            "My decks",
            "Science",
            "Math",
            "Social science",
            "Business",
            "Technology",
            "Humanities",
          ].map((f) => (
            <button key={f} aria-pressed={group === f} onClick={() => G(f)}>
              {f}
            </button>
          ))}
          <select
            aria-label="Sort decks"
            className="deckSort"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option>Default order</option>
            {hasFavorites && <option>Favorites first</option>}
            <option>Most players</option>
            <option>Subject A–Z</option>
          </select>
        </div>
        {(searching || group !== "All" || !list.length) && (
          <div className="libraryMatches">
            <span role="status">
              {emptyPersonal
                ? "Your saved decks will appear here."
                : list.length
                  ? list.length +
                    (list.length === 1 ? " deck" : " decks") +
                    (group === "All" ? "" : " in " + group)
                  : outside
                    ? "No matches in " + group + "."
                    : "No matching decks."}
            </span>
            {outside && (
              <button
                onClick={() => {
                  G("All");
                  search.current?.focus();
                }}
              >
                Show{" "}
                {matching.length === 1
                  ? "1 match"
                  : "all " + matching.length + " matches"}
              </button>
            )}
            {emptyPersonal && (
              <button id="createPersonalDeck" onClick={() => newDeck(true)}>
                Create a deck
              </button>
            )}
            <button
              onClick={() => {
                G("All");
                Q("");
                search.current?.focus();
              }}
            >
              Clear filters
            </button>
          </div>
        )}
        <div className="shelf" onKeyDown={navigateShelf}>
          {list.map((d) => (
            <Tile
              key={d.id}
              d={d}
              favorite={favorites.includes(d.id)}
              open={() => open(d)}
            />
          ))}
        </div>
      </div>
    </>
  );
}
