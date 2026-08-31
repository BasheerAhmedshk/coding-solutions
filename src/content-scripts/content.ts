import type { PlatformAdapter } from "../shared/types";
import { HackerEarthAdapter } from "./hackerearth";
import { HackerRankAdapter } from "./hackerrank";
import { LeetCodeAdapter } from "./leetcode";

let adapter: PlatformAdapter | null = null;
if (location.hostname.includes("leetcode.com")) adapter = new LeetCodeAdapter();
else if (location.hostname.includes("hackerrank.com")) adapter = new HackerRankAdapter();
else if (location.hostname.includes("hackerearth.com")) adapter = new HackerEarthAdapter();

adapter?.init();
