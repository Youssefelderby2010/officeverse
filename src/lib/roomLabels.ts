import React from 'react';
import type { Language, Room } from '../types';

export function getRoomTypeLabel(type: Room['room_type'], lang: Language): string {
  const labels: Record<Room['room_type'], { ar: string; en: string }> = {
    reception: { ar: 'استقبال ومقر الترحيب', en: 'Reception' },
    meeting: { ar: 'قاعة اجتماعات', en: 'Meeting Room' },
    team: { ar: 'غرفة فريق العمل', en: 'Team Room' },
    private: { ar: 'غرفة خاصة مغلقة', en: 'Private Room' },
    project: { ar: 'مساحة عمل مشروع', en: 'Project Workspace' },
  };
  return labels[type]?.[lang] ?? type;
}

export function getRoomPurposeHint(type: Room['room_type'], lang: Language): string {
  const hints: Record<Room['room_type'], { ar: string; en: string }> = {
    reception: {
      ar: 'الاستقبال المركزي، متابعة حالة الفريق، الإعلانات واستقبال الموظفين الجدد',
      en: 'Central reception, live presence, announcements, and onboarding',
    },
    meeting: {
      ar: 'اجتماعات الفرق المجدولة ومراجعة الخطط والقرارات',
      en: 'Scheduled team meetings, reviews, and decision syncs',
    },
    team: {
      ar: 'مساحة تعاون يومية مفتوحة لأعضاء القسم والفريق',
      en: 'Daily open collaboration space for department members',
    },
    private: {
      ar: 'غرفة مقيدة الوصول متاحة فقط للأعضاء المصرح لهم',
      en: 'Restricted access room for invited members only',
    },
    project: {
      ar: 'متابعة تسليمات المشروع والتنسيق الفني المباشر',
      en: 'Dedicated project execution and coordination hub',
    },
  };
  return hints[type]?.[lang] ?? '';
}

export function formatOccupancyText(current: number, capacity: number, lang: Language): string {
  if (lang === 'ar') {
    return `الموجودون الآن: ${current} من ${capacity}`;
  }
  return `Currently inside: ${current} of ${capacity}`;
}
