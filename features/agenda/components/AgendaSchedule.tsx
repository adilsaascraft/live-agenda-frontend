"use client";

import { memo, useEffect, useMemo, useState } from "react";
import { MapPin } from "lucide-react";

import type { AgendaRef, FilteredSession } from "../types/agenda.types";
import { colors } from "@/lib/constants/colors";
import { formatDate } from "@/features/dashboard/dashboard.utils";
import { getSessionElementId, getTopicElementId } from "../utils/agenda.utils";
import { AGENDA_REVEAL_EVENT } from "../hooks/useSpeakerNavigation";
import { useHighlight } from "./HighlightContext";
import { SessionCard } from "./SessionCard";

import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from "@/components/ui/accordion";

interface AgendaScheduleProps {
  filtered: readonly FilteredSession[];
}

interface HallGroup {
  key: string;
  hall: AgendaRef | null;
  sessions: FilteredSession[];
}

interface DateGroup {
  dateKey: string;
  sessionDate: string;
  halls: HallGroup[];
}

/**
 * Day → hall → sessions. `filtered` is already ordered by the model
 * (date → hall A–Z → start time), so grouping only has to bucket consecutive
 * items; the order inside every bucket is preserved.
 */
function groupSessionsByDateAndHall(
  filtered: readonly FilteredSession[],
): DateGroup[] {
  const dateMap = new Map<string, DateGroup>();

  for (const item of filtered) {
    const { session } = item;
    let day = dateMap.get(session.dateKey);

    if (!day) {
      day = {
        dateKey: session.dateKey,
        sessionDate: session.sessionDate,
        halls: [],
      };
      dateMap.set(session.dateKey, day);
    }

    const hallKey = session.hall?.id ?? "no-hall";
    let hallGroup = day.halls.find((group) => group.key === hallKey);

    if (!hallGroup) {
      hallGroup = { key: hallKey, hall: session.hall, sessions: [] };
      day.halls.push(hallGroup);
    }

    hallGroup.sessions.push(item);
  }

  return Array.from(dateMap.values());
}

/** Hall name pill shown on the right of each day / hall row. */
function HallBadge({ hall }: { hall: AgendaRef | null }) {
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm font-semibold"
      style={{
        backgroundColor: colors.orange[50],
        borderColor: colors.orange[200],
        color: colors.orange[900],
      }}
    >
      <MapPin className="size-4 shrink-0" aria-hidden="true" />
      {hall ? hall.name : "Hall not assigned"}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* One accordion per session                                                   */
/* -------------------------------------------------------------------------- */

interface SessionAccordionProps {
  item: FilteredSession;
}

const SessionAccordion = memo(function SessionAccordion({
  item,
}: SessionAccordionProps) {
  const { session, topics } = item;
  const value = session.id;

  const [open, setOpen] = useState(true);

  const { elementId: highlightedId, searchElementIds } = useHighlight();

  // DOM ids that live inside this session's panel.
  const ownIds = useMemo(
    () =>
      new Set<string>([
        getSessionElementId(session.id),
        ...topics.map((topic) => getTopicElementId(topic.id)),
      ]),
    [session.id, topics],
  );

  // Speaker navigation targets a card that is not rendered while collapsed.
  useEffect(() => {
    const onReveal = (event: Event) => {
      const target = (event as CustomEvent<string>).detail;
      if (ownIds.has(target)) setOpen(true);
    };

    window.addEventListener(AGENDA_REVEAL_EVENT, onReveal);
    return () => window.removeEventListener(AGENDA_REVEAL_EVENT, onReveal);
  }, [ownIds]);

  // Schedule search / highlight: make sure matching cards are visible.
  useEffect(() => {
    const hit =
      (highlightedId != null && ownIds.has(highlightedId)) ||
      (searchElementIds ?? []).some((id) => ownIds.has(id));

    if (hit) setOpen(true);
  }, [highlightedId, searchElementIds, ownIds]);

  return (
    // Sky border around the whole session (title + card + topics)
    <div className="overflow-hidden rounded-xl border-2 border-zinc-300 bg-background">
      <Accordion
        value={open ? [value] : []}
        onValueChange={(next: unknown) =>
          setOpen(Array.isArray(next) ? next.length > 0 : Boolean(next))
        }
        className="w-full"
      >
        <AccordionItem value={value} className="border-0">
          <AccordionTrigger
            aria-label={`Toggle session ${session.name}`}
            className="hover:no-underline"
          >
            {/* Session name centred - only while collapsed */}
            {open ? (
              <span className="sr-only">{session.name}</span>
            ) : (
              <span className="flex-1 px-2 text-center text-base font-bold leading-snug tracking-tight text-zinc-800 sm:text-lg">
                {session.name}
              </span>
            )}
          </AccordionTrigger>

          <AccordionContent className="pb-0">
            <div className="px-3 pt-1 pb-3">
              <SessionCard session={session} topics={topics} />
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/* Schedule                                                                    */
/* -------------------------------------------------------------------------- */

export const AgendaSchedule = memo(function AgendaSchedule({
  filtered,
}: AgendaScheduleProps) {
  const groupedSessions = useMemo(
    () => groupSessionsByDateAndHall(filtered),
    [filtered],
  );

  if (groupedSessions.length === 0) {
    return null;
  }

  return (
    <div className="space-y-8">
      {groupedSessions.map((dateGroup, dateIndex) => (
        <section
          key={dateGroup.dateKey}
          data-agenda-date-section
          className="space-y-5"
        >
          {dateGroup.halls.map((hallGroup, hallIndex) => (
            <div key={hallGroup.key} className="space-y-5">
              {/* Day title on the left (first hall only) · hall name on the right */}
              <div className="flex items-center gap-3">
                {hallIndex === 0 && (
                  <h2 className="text-base font-bold tracking-tight text-rose-900 sm:text-lg">
                    Day {dateIndex + 1} : {formatDate(dateGroup.sessionDate)}
                  </h2>
                )}

                <div
                  className="h-px min-w-4 flex-1 bg-zinc-200"
                  aria-hidden="true"
                />

                <HallBadge hall={hallGroup.hall} />
              </div>

              {hallGroup.sessions.map((item) => (
                <SessionAccordion key={item.session.id} item={item} />
              ))}
            </div>
          ))}
        </section>
      ))}
    </div>
  );
});
