import { CapabilityProfile } from '../../engine/schema';

/**
 * Реестр предопределенных профилей (V2: Capabilities).
 */
export const PREDEFINED_PROFILES: Record<string, CapabilityProfile> = {
  'smm_content': {
    specialty_title: 'SMM Content Maker',
    domain: 'SMM',
    capabilities: [
      { action: 'edit', object: 'dynamic reels and shorts', context: 'social media', cluster: 'visual_composition', confidence: 1.0 },
      { action: 'write', object: 'engaging stories and posts', context: 'community engagement', cluster: 'storytelling', confidence: 1.0 },
      { action: 'create', object: 'content plans', context: 'digital marketing', cluster: 'information_structuring', confidence: 0.9 }
    ],
    evidence: [],
    analysis: { seniority_level: 'middle', domain_knowledge: ['SMM', 'Content Creation'] }
  },
  'copy_expert': {
    specialty_title: 'Expert Copywriter',
    domain: 'Copywriting',
    capabilities: [
      { action: 'write', object: 'expert longreads', context: 'telegram channels', cluster: 'storytelling', confidence: 1.0 },
      { action: 'structure', object: 'complex information', context: 'educational content', cluster: 'information_structuring', confidence: 1.0 },
      { action: 'persuade', object: 'readers', context: 'marketing sales', cluster: 'persuasive_communication', confidence: 0.9 }
    ],
    evidence: [],
    analysis: { seniority_level: 'senior', domain_knowledge: ['Media', 'EdTech'] }
  },
  'design_web': {
    specialty_title: 'Web Designer',
    domain: 'Design',
    capabilities: [
      { action: 'design', object: 'landing pages', context: 'web/mobile', cluster: 'visual_composition', confidence: 1.0 },
      { action: 'prototype', object: 'user interfaces', context: 'product design', cluster: 'creative_ideation', confidence: 0.9 },
      { action: 'structure', object: 'visual hierarchy', context: 'branding', cluster: 'information_structuring', confidence: 0.9 }
    ],
    evidence: [],
    analysis: { seniority_level: 'middle', domain_knowledge: ['Web Design', 'UI/UX'] }
  }
};

export type PredefinedProfileKey = keyof typeof PREDEFINED_PROFILES;

export const getAvailableDomains = () => {
  const domains = new Set<string>();
  Object.values(PREDEFINED_PROFILES).forEach(a => domains.add(a.domain));
  return Array.from(domains);
};

export const getProfilesByDomain = (domain: string) => {
  return Object.entries(PREDEFINED_PROFILES)
    .filter(([_, profile]) => profile.domain === domain)
    .map(([key, profile]) => ({ key, ...profile }));
};
