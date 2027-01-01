"use client";

/**
 * Whose results the clinic's components are reading, and through which door.
 *
 * A carer reads a patient under `subjects/{id}`; an admin reads somebody who signed up
 * under `admin/people/{user_id}`, which answers with the same bodies (timeline, landscape,
 * layers, period) and nothing else: a recording itself - its signal, its notes - stays the
 * carers' to open. The components take an id and ask here for the rest, so the two pages
 * are one set of components. Without a provider it is the clinic's door.
 */
import { createContext, useContext } from "react";

export interface ResultsSource {
  /** Where the results of `id` are asked for, without a slash at the end. */
  path: (id: string) => string;
  /** What names `id` in a query's key: two doors never share an answer. */
  key: (id: string) => string;
  /** Whether the reader may open a recording: its signal, its notes, "not opened". */
  recordings: boolean;
  /**
   * How long an answer is not asked again, in ms: the admin's page draws the same answer
   * in more than one place, the clinic's reads it anew each time a part is opened.
   */
  staleTime: number;
}

export const CLINIC_SOURCE: ResultsSource = {
  path: (id) => `subjects/${id}`,
  key: (id) => id,
  recordings: true,
  staleTime: 0,
};

export const ADMIN_SOURCE: ResultsSource = {
  path: (id) => `admin/people/${id}`,
  key: (id) => `admin/people/${id}`,
  recordings: false,
  staleTime: 60_000,
};

const Source = createContext<ResultsSource>(CLINIC_SOURCE);

export const ResultsSourceProvider = Source.Provider;

export function useResultsSource(): ResultsSource {
  return useContext(Source);
}
