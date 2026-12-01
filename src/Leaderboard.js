import React, { useEffect, useRef, useState } from "react";
import { FaStar, FaRegStar, FaRegCommentDots } from "react-icons/fa";
import "./Leaderboard.css";
import {
  getUserData,
  getFavoritesOnly,
  storeFavoritesOnly,
  getFavoritesIntroSeen,
  storeFavoritesIntroSeen,
} from "./localStorageUtils";
import { fetchFavorites, addFavorite, removeFavorite } from "./Stats";
import { getHMSFormat } from "./appUtils";
import { useNavigate } from "react-router-dom";
import { YESTERDAY } from "./App";

const WIN = "win";

const getLoggedInWinners = (players) => {
  if (!players) return [];
  return players.filter((e) => e.status === WIN && e.was_logged_in);
};

const getUserPosition = (winners, email) => {
  for (const [position, player] of winners.entries()) {
    if (player.email === email) return [position, player];
  }
  return [null, null];
};

const getTodaysPLayers = (email, globalStats, n = 5) => {
  const allWinners = getLoggedInWinners(globalStats);
  const winners = allWinners.slice(0, n);
  const [userPosition, user] = getUserPosition(allWinners, email);
  if (userPosition && userPosition > 4 && user && user.status === WIN) {
    winners.push({ ...user, position: userPosition + 1 });
  }
  return winners;
};

const TODAY_FAILED_TEXT = "לא הצליח/ה לפתור היום";
const MISSING_TEXT = {
  today: "לא שיחק/ה היום",
  week: "לא ניצח/ה השבוע",
  alltime: "עדיין לא ניצח/ה אף פעם",
  score: "אין עדיין ניקוד",
};

const withPositions = (rows) =>
  (rows || []).map((row, index) => ({ ...row, position: index + 1 }));

// Today's missing favorites: those who played and failed come first (with their
// own note), then those who didn't play at all.
const markTodayFailures = (rows, todayPlayers) => {
  const played = new Set(todayPlayers || []);
  const kept = rows.filter((row) => !row.missing);
  const missing = rows.filter((row) => row.missing);
  const failed = missing
    .filter((row) => played.has(row.email))
    .map((row) => ({ ...row, note: TODAY_FAILED_TEXT }));
  const didntPlay = missing.filter((row) => !played.has(row.email));
  return [...kept, ...failed, ...didntPlay];
};

// Keep only the user's own rows and their favorites' rows (with their global
// position), then append every favorite that isn't in the list at all.
const toFavoritesView = (rows, favorites, email, nameByEmail) => {
  const favoriteEmails = new Set(favorites.map((f) => f.email));
  const kept = rows.filter(
    (row) =>
      row.email && (row.email === email || favoriteEmails.has(row.email)),
  );
  const present = new Set(kept.map((row) => row.email));
  const missing = favorites
    .filter((f) => !present.has(f.email))
    .map((f) => ({
      email: f.email,
      user_name: nameByEmail[f.email] || f.user_name,
      missing: true,
    }));
  return [...kept, ...missing];
};

const MissingFavoriteRow = ({ player, mode }) => (
  <tr className="favorite-missing">
    <td dir="rtl">{player.user_name}</td>
    <td dir="rtl" className="favorite-missing-note">
      {player.note || MISSING_TEXT[mode]}
    </td>
  </tr>
);

const NoFavoritesRow = () => (
  <tr>
    <td dir="rtl">סמנו חברים בכוכב בטבלת הדירוג המצטבר ⭐</td>
  </tr>
);

const DailyLeaders = ({ players, email, isMultiRiddle }) => {
  if (players.length === 0) {
    return (
      <tr>
        <td dir="rtl">אין עדיין מנצחים היום...</td>
      </tr>
    );
  }

  return players.map((player, index) =>
    player.missing ? (
      <MissingFavoriteRow key={index} player={player} mode="today" />
    ) : (
      <tr key={index} className={player.email === email ? "highlight" : ""}>
        <td>#{player.position || index + 1}</td>
        <td>
          {player.user_name}{" "}
          {(player.position || index + 1) === 1 &&
            player.email === email &&
            "🥇"}
        </td>
        {isMultiRiddle && (
          <td>{player.score !== 5 ? player.score + "/5" : "🏆"}</td>
        )}
        <td>{getHMSFormat(player.time)}</td>
      </tr>
    ),
  );
};

const AllTimeLeaders = ({ players, email, favoritesView, n = 5 }) => {
  let nPlayers = players;
  if (!favoritesView) {
    nPlayers = players.slice(0, n);
    const [userPosition, user] = getUserPosition(players, email);
    if (userPosition && userPosition >= n && user) {
      nPlayers.push({ ...user, position: userPosition + 1 });
    }
  }
  return nPlayers.map((player, index) =>
    player.missing ? (
      <MissingFavoriteRow key={index} player={player} mode="alltime" />
    ) : (
      <tr key={index} className={player.email === email ? "highlight" : ""}>
        <td>#{player.position || index + 1}</td>
        <td>
          {player.user_name}{" "}
          {(player.position || index + 1) === 1 &&
            player.email === email &&
            "🥇"}
        </td>
        <td>{player.count}</td>
      </tr>
    ),
  );
};

const WeeklyWinners = ({ players, email }) => {
  return players.map((player, index) =>
    player.missing ? (
      <MissingFavoriteRow key={index} player={player} mode="week" />
    ) : (
      <tr key={index} className={player.email === email ? "highlight" : ""}>
        <td>{player.date}</td>
        <td>
          {player.user_name || "😔"}{" "}
          {index === 0 && player.email === email && "🥇"}
        </td>
        <td>{getHMSFormat(player.time)}</td>
      </tr>
    ),
  );
};

const ScoreLeaders = ({ players, email, favoriteEmails, onToggleFavorite }) => {
  const userRowRef = useRef(null);

  useEffect(() => {
    if (userRowRef.current) {
      userRowRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, []);

  return (
    <>
      {players.map((player, index) =>
        player.missing ? (
          <MissingFavoriteRow key={player.email} player={player} mode="score" />
        ) : (
          <tr
            key={player.email}
            ref={player.email === email ? userRowRef : null}
            className={player.email === email ? "highlight" : ""}
          >
            <td>{player.position || index + 1}</td>
            <td dir="rtl">{player.user_name}</td>
            <td>{player.score}</td>
            {onToggleFavorite && (
              <td className="star-cell">
                {player.email !== email && (
                  <button
                    className={
                      "star-button" +
                      (favoriteEmails.has(player.email) ? " active" : "")
                    }
                    onClick={() => onToggleFavorite(player)}
                    aria-label="מועדף"
                  >
                    {favoriteEmails.has(player.email) ? (
                      <FaStar />
                    ) : (
                      <FaRegStar />
                    )}
                  </button>
                )}
              </td>
            )}
          </tr>
        ),
      )}
    </>
  );
};

const TableNavigation = ({ mode, setMode }) => {
  const modes = ["today", "week", "alltime", "score"];
  const modeLabels = {
    today: "היום",
    week: "מנצחי השבוע",
    alltime: "כל הזמנים",
    score: "דירוג מצטבר",
  };

  const handleArrowClick = (direction) => {
    const currentIndex = modes.indexOf(mode);
    const newIndex =
      direction === "left"
        ? (currentIndex - 1 + modes.length) % modes.length
        : (currentIndex + 1) % modes.length;
    setMode(modes[newIndex]);
  };

  return (
    <div className="leaderboard-nav">
      <button className="arrow-button" onClick={() => handleArrowClick("left")}>
        ◀
      </button>
      <div className="mode-label">{modeLabels[mode]}</div>
      <button
        className="arrow-button"
        onClick={() => handleArrowClick("right")}
      >
        ▶
      </button>
    </div>
  );
};

// One-time note introducing favorites, shown until the user dismisses it.
const FavoritesIntro = ({ onClose }) => (
  <div className="favorites-intro" dir="rtl">
    <span>
      <FaStar className="favorites-intro-star" /> חדש! סמנו חברים בכוכב בטבלת
      הדירוג המצטבר, ואז לחצו על <b>מועדפים</b> כדי לראות רק אותם
    </span>
    <button
      className="favorites-intro-close"
      onClick={onClose}
      aria-label="סגור"
    >
      ✕
    </button>
  </div>
);

const FavoritesToggle = ({ favoritesOnly, setFavoritesOnly, pulse }) => (
  <button
    className={
      "favorites-toggle" +
      (favoritesOnly ? " active" : "") +
      (pulse ? " pulse" : "")
    }
    onClick={() => setFavoritesOnly(!favoritesOnly)}
    title={favoritesOnly ? "הצג את כולם" : "מועדפים בלבד"}
    aria-label="מועדפים בלבד"
    aria-pressed={favoritesOnly}
  >
    {favoritesOnly ? <FaStar /> : <FaRegStar />}
    <span className="favorites-toggle-label">מועדפים</span>
  </button>
);

const TableView = ({
  mode,
  todayWinners,
  isMultiRiddle,
  leaderBoardStats,
  email,
  favorites,
  favoritesOnly,
  onToggleFavorite,
}) => {
  const favoriteEmails = new Set((favorites || []).map((f) => f.email));
  const nameByEmail = {};
  (leaderBoardStats.personalScores || []).forEach((p) => {
    nameByEmail[p.email] = p.user_name;
  });
  const view = (rows) =>
    favoritesOnly ? toFavoritesView(rows, favorites, email, nameByEmail) : rows;

  const showNoFavorites = favoritesOnly && favorites.length === 0;

  return (
    <table>
      <thead dir="rtl"></thead>
      <tbody>
        {showNoFavorites && <NoFavoritesRow />}
        {showNoFavorites && mode !== "score" ? null : mode === "today" ? (
          <DailyLeaders
            players={
              favoritesOnly
                ? markTodayFailures(
                    view(
                      withPositions(
                        getLoggedInWinners(leaderBoardStats.globalStats),
                      ),
                    ),
                    leaderBoardStats.todayPlayers,
                  )
                : todayWinners
            }
            email={email}
            isMultiRiddle={isMultiRiddle}
          />
        ) : mode === "week" ? (
          <WeeklyWinners
            players={view(leaderBoardStats.weeklyWinners || [])}
            email={email}
          />
        ) : mode === "alltime" ? (
          <AllTimeLeaders
            players={
              favoritesOnly
                ? view(withPositions(leaderBoardStats.allTimeWinners))
                : leaderBoardStats.allTimeWinners
            }
            email={email}
            favoritesView={favoritesOnly}
          />
        ) : (
          <ScoreLeaders
            players={
              // With no favorites yet, keep the full list so the user can star someone.
              favoritesOnly && favorites.length > 0
                ? view(withPositions(leaderBoardStats.personalScores))
                : leaderBoardStats.personalScores
            }
            email={email}
            favoriteEmails={favoriteEmails}
            onToggleFavorite={onToggleFavorite}
          />
        )}
      </tbody>
    </table>
  );
};

function Leaderboard({ leaderBoardStats, isMultiRiddle, onOpenChat }) {
  const navigate = useNavigate();
  const [mode, setMode] = useState("today");
  const userData = getUserData();
  const email = userData && userData.loggedIn ? userData.email : "";
  const canUseFavorites = Boolean(email) && String(email).includes("@");
  const [favorites, setFavorites] = useState([]);
  const [favoritesOnly, setFavoritesOnlyState] = useState(getFavoritesOnly);
  const [showIntro, setShowIntro] = useState(() => !getFavoritesIntroSeen());
  const todayWinners = getTodaysPLayers(email, leaderBoardStats.globalStats);

  const dismissIntro = () => {
    if (!showIntro) return;
    setShowIntro(false);
    storeFavoritesIntroSeen();
  };

  useEffect(() => {
    if (!canUseFavorites) return;
    fetchFavorites(email)
      .then(setFavorites)
      .catch((e) => console.error(e));
  }, [canUseFavorites, email]);

  const setFavoritesOnly = (value) => {
    dismissIntro();
    setFavoritesOnlyState(value);
    storeFavoritesOnly(value);
  };

  const onToggleFavorite = async (player) => {
    dismissIntro();
    const isFavorite = favorites.some((f) => f.email === player.email);
    const previous = favorites;
    setFavorites(
      isFavorite
        ? favorites.filter((f) => f.email !== player.email)
        : [...favorites, { email: player.email, user_name: player.user_name }],
    );
    try {
      if (isFavorite) await removeFavorite(email, player.email);
      else await addFavorite(email, player.email, player.user_name);
    } catch (e) {
      console.error(e);
      setFavorites(previous);
    }
  };

  return (
    <div className="leaderboard-wrapper">
      <div className="leaderboard">
        <TableNavigation mode={mode} setMode={setMode} />
        {canUseFavorites && (
          <FavoritesToggle
            favoritesOnly={favoritesOnly}
            setFavoritesOnly={setFavoritesOnly}
            pulse={showIntro}
          />
        )}
        {onOpenChat && (
          <button
            className="chat-corner-button"
            onClick={onOpenChat}
            title="צ'אט החידה"
            aria-label="צ'אט החידה"
          >
            <FaRegCommentDots />
            <span className="favorites-toggle-label">צ'אט</span>
          </button>
        )}
        {canUseFavorites && showIntro && (
          <FavoritesIntro onClose={dismissIntro} />
        )}
        <TableView
          mode={mode}
          todayWinners={todayWinners}
          isMultiRiddle={isMultiRiddle}
          leaderBoardStats={leaderBoardStats}
          email={email}
          favorites={favorites}
          favoritesOnly={canUseFavorites && favoritesOnly}
          onToggleFavorite={canUseFavorites ? onToggleFavorite : null}
        />
      </div>
      {mode === "today" && (
        <button
          className="yesterday-button"
          onClick={() => navigate(YESTERDAY)}
        >
          מה היה אתמול?
        </button>
      )}
    </div>
  );
}

export default Leaderboard;
