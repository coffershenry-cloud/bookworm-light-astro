import dateFormat from "@/lib/utils/dateFormat";
import { humanize, slugify } from "@/lib/utils/textConverter";
import Fuse from "fuse.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { BiCalendarEdit, BiCategoryAlt } from "react-icons/bi";

export type SearchItem = {
  slug: string;
  data: any;
  content: any;
};

interface Props {
  searchList: SearchItem[];
}

interface SearchResult {
  item: SearchItem;
  refIndex: number;
}

const SEARCH_PROMPTS = [
  "How can I get more customers?",
  "How can I accept payments?",
  "How can I generate more leads?",
  "How do I set up business email?",
  "How can I run better ads?",
  "How do I manage my business finances?",
  "Which software should I use?",
  "How can I protect my business?",
  "How do I get more sales?",
  "How can I reduce business expenses?",
];

function createReadableExcerpt(content: unknown): string {
  if (typeof content !== "string") return "";

  return content
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(p|div|h[1-6]|li|blockquote|section|article)>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export default function SearchBar({ searchList }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [inputVal, setInputVal] = useState("");
  const [searchResults, setSearchResults] =
    useState<SearchResult[] | null>(null);
  const [promptIndex, setPromptIndex] = useState(0);
  const [focused, setFocused] = useState(false);

  const fuse = useMemo(
    () =>
      new Fuse(searchList, {
        keys: [
          { name: "data.title", weight: 5 },
          { name: "data.meta_title", weight: 4 },
          { name: "data.description", weight: 4 },
          { name: "data.primary_keyword", weight: 4 },
          { name: "data.target_keywords", weight: 3 },
          { name: "data.problems", weight: 3 },
          { name: "data.solutions", weight: 3 },
          { name: "data.business_types", weight: 2 },
          { name: "data.industries", weight: 2 },
          { name: "data.categories", weight: 2 },
          { name: "data.tags", weight: 2 },
          { name: "content", weight: 1 },
        ],
        includeMatches: true,
        minMatchCharLength: 2,
        threshold: 0.38,
        ignoreLocation: true,
        findAllMatches: true,
      }),
    [searchList],
  );

  useEffect(() => {
    const searchUrl = new URLSearchParams(window.location.search);
    const searchStr = searchUrl.get("q");

    if (searchStr) setInputVal(searchStr);

    const focusTimer = window.setTimeout(() => {
      if (inputRef.current) {
        inputRef.current.selectionStart =
          inputRef.current.selectionEnd = searchStr?.length || 0;
      }
    }, 50);

    return () => window.clearTimeout(focusTimer);
  }, []);

  useEffect(() => {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    if (reducedMotion || focused || inputVal.trim()) return;

    const interval = window.setInterval(() => {
      setPromptIndex((current) => (current + 1) % SEARCH_PROMPTS.length);
    }, 4000);

    return () => window.clearInterval(interval);
  }, [focused, inputVal]);

  useEffect(() => {
    const query = inputVal.trim();
    const results = query.length > 1 ? fuse.search(query) : [];

    setSearchResults(results);

    const searchParams = new URLSearchParams(window.location.search);

    if (query) {
      searchParams.set("q", query);
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}?${searchParams.toString()}`,
      );
    } else {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [inputVal, fuse]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setInputVal(event.currentTarget.value);
  };

  return (
    <div className="min-h-[45vh]">
      <div className="relative">
        <input
          ref={inputRef}
          className="form-input w-full text-center"
          placeholder={SEARCH_PROMPTS[promptIndex]}
          type="search"
          name="search"
          value={inputVal}
          onChange={handleChange}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoComplete="off"
          autoFocus
          aria-label="Search InkGlobe articles"
        />
      </div>

      {inputVal.trim().length > 1 && (
        <div className="my-6 text-center text-text">
          Found {searchResults?.length ?? 0}
          {(searchResults?.length ?? 0) === 1 ? " result" : " results"} for
          {" "}
          <strong>“{inputVal.trim()}”</strong>
        </div>
      )}

      {inputVal.trim().length > 1 &&
        searchResults?.length === 0 && (
          <p className="my-10 text-center text-text">
            No matching articles found. Try a different search phrase.
          </p>
        )}

      <div className="row">
        {searchResults?.map(({ item }) => {
          const categories = item.data.categories ?? [];
          const excerpt =
            item.data.description?.trim() ||
            createReadableExcerpt(item.content);

          return (
            <div key={item.slug} className="col-12 mb-8 sm:col-6">
              {item.data.image && (
                <a
                  href={`/${item.slug}`}
                  className="rounded-lg block hover:text-primary overflow-hidden group"
                >
                  <img
                    className="group-hover:scale-[1.03] transition duration-300 w-full"
                    src={item.data.image}
                    alt={item.data.title}
                    width={445}
                    height={230}
                    loading="lazy"
                  />
                </a>
              )}

              <ul className="mt-6 mb-4 flex flex-wrap items-center text-text">
                <li className="mr-5 flex items-center flex-wrap font-medium">
                  <BiCalendarEdit className="mr-1 h-5 w-5 text-gray-600" />
                  {item.data.date ? dateFormat(item.data.date) : ""}
                </li>

                {categories.length > 0 && (
                  <li className="mr-5 flex items-center flex-wrap">
                    <BiCategoryAlt className="mr-1 h-[18px] w-[18px] text-gray-600" />
                    <ul>
                      {categories.map((category: string, index: number) => (
                        <li key={category} className="inline-block">
                          <a
                            href={`/categories/${slugify(category)}/`}
                            className="mr-2 hover:text-primary font-medium"
                          >
                            {humanize(category)}
                            {index !== categories.length - 1 && ","}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </li>
                )}
              </ul>

              <h3 className="mb-2">
                <a
                  href={`/${item.slug}`}
                  className="block hover:text-primary transition duration-300"
                >
                  {item.data.title}
                </a>
              </h3>

              <p className="text-text line-clamp-2">{excerpt}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
