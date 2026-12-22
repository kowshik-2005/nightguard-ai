import { defineSkill, parseProjectCapabilities } from '@future-agi/omega-core';
import manifest from './omega.capabilities.json' with { type: 'json' };

export const reviewedSkills = parseProjectCapabilities(manifest, 'omega.capabilities.json').skills.map(skill => defineSkill(skill));
