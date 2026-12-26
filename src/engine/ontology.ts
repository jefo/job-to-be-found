/**
 * SEED ONTOLOGY V1
 * Ядро графа способностей. Используется для канонизации и "заземления" LLM.
 */

export const CAPABILITY_CLUSTERS = [
  "storytelling",
  "persuasive_communication",
  "information_structuring",
  "research_and_analysis",
  "audience_engagement",
  "creative_ideation",
  "visual_composition",
  "technical_problem_solving",
  "software_engineering",
  "data_analysis",
  "project_coordination",
  "teaching_and_explanation"
] as const;

export type CapabilityCluster = typeof CAPABILITY_CLUSTERS[number];

export interface SeedSkill {
  canonical_skill: string;
  aliases: string[];
  capability: CapabilityCluster;
  category: string;
}

export const SEED_SKILLS: SeedSkill[] = [
  // --- Content / Copywriting ---
  {
    canonical_skill: "copywriting",
    aliases: ["ad copywriting", "marketing copy", "sales copy"],
    capability: "persuasive_communication",
    category: "content"
  },
  {
    canonical_skill: "product_description_writing",
    aliases: ["product copy", "product card writing", "ecommerce copy"],
    capability: "persuasive_communication",
    category: "content"
  },
  {
    canonical_skill: "film_synopsis_writing",
    aliases: ["film description writing", "movie synopsis"],
    capability: "storytelling",
    category: "content"
  },
  {
    canonical_skill: "script_writing",
    aliases: ["video script", "youtube script", "tiktok script"],
    capability: "storytelling",
    category: "content"
  },
  
  // --- SMM / Marketing ---
  {
    canonical_skill: "content_marketing",
    aliases: ["content strategy", "content marketing strategy"],
    capability: "audience_engagement",
    category: "marketing"
  },
  {
    canonical_skill: "social_media_management",
    aliases: ["smm", "social media marketing"],
    capability: "audience_engagement",
    category: "marketing"
  },

  // --- Video / Media ---
  {
    canonical_skill: "video_editing",
    aliases: ["video montage", "video cutting"],
    capability: "visual_composition",
    category: "media"
  },
  {
    canonical_skill: "motion_graphics",
    aliases: ["motion design"],
    capability: "visual_composition",
    category: "media"
  }
];

/**
 * Хелпер для поиска канонического навыка по алиасу
 */
export const findCanonicalSkill = (rawSkill: string): SeedSkill | undefined => {
  const normalized = rawSkill.toLowerCase().trim();
  return SEED_SKILLS.find(s => 
    s.canonical_skill === normalized || s.aliases.includes(normalized)
  );
};
