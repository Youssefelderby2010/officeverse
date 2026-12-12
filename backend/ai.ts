import { GoogleGenAI } from '@google/genai';

export function isGeminiConfigured(apiKey?: string): boolean {
  if (!apiKey) return false;
  const trimmed = apiKey.trim();
  return trimmed.length > 10 && trimmed !== 'MY_GEMINI_API_KEY';
}

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function generateMeetingSummaryAI(
  apiKey: string | undefined,
  input: {
    title: string;
    agenda: string;
    notes: string;
    lang: 'ar' | 'en';
  }
): Promise<{ configured: boolean; summary: string }> {
  if (!isGeminiConfigured(apiKey)) {
    const fallback =
      input.lang === 'ar'
        ? `ملخص تلقائي (الوضع القياسي بدون مفتاح ذكاء اصطناعي):\n• الاجتماع: ${input.title}\n• جدول الأعمال: ${input.agenda || 'غير محدد'}\n• الملاحظات: ${input.notes || 'لا توجد ملاحظات إضافية'}\n• التوصية: متابعة بنود العمل وتحديد المواعيد النهائية مع المشاركين.`
        : `Standard Summary (AI key not configured):\n• Meeting: ${input.title}\n• Agenda: ${input.agenda || 'Not specified'}\n• Notes: ${input.notes || 'No notes recorded'}\n• Next step: Assign owners and due dates for each agenda item.`;
    return { configured: false, summary: fallback };
  }

  const ai = createGeminiClient(apiKey!);
  const langLabel = input.lang === 'ar' ? 'Arabic' : 'English';
  const prompt = `Summarize this enterprise meeting concisely in ${langLabel} with 3 sections: Executive Summary, Key Decisions, and Action Items.\n\nTitle: ${input.title}\nAgenda:\n${input.agenda}\nNotes:\n${input.notes}`;
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction: 'You are an executive operations assistant for OFFICEVERSE. Be clear, structured, and concise.',
    },
  });
  return {
    configured: true,
    summary: response.text?.trim() || '',
  };
}

export async function suggestTaskDescriptionAI(
  apiKey: string | undefined,
  input: {
    title: string;
    projectName?: string;
    lang: 'ar' | 'en';
  }
): Promise<{ configured: boolean; description: string }> {
  if (!isGeminiConfigured(apiKey)) {
    const fallback =
      input.lang === 'ar'
        ? `الهدف: تنفيذ "${input.title}"${input.projectName ? ` ضمن مشروع ${input.projectName}` : ''}.\n\nمعايير الإنجاز:\n1. تحديد المتطلبات الفنية ونطاق التنفيذ.\n2. مراجعة الجودة والأمان مع الفريق.\n3. التوثيق وتحديث حالة المهمة عند الإغلاق.`
        : `Objective: Deliver "${input.title}"${input.projectName ? ` under ${input.projectName}` : ''}.\n\nAcceptance Criteria:\n1. Define scope and technical requirements.\n2. Complete peer and security review.\n3. Document outcomes and mark complete.`;
    return { configured: false, description: fallback };
  }

  const ai = createGeminiClient(apiKey!);
  const langLabel = input.lang === 'ar' ? 'Arabic' : 'English';
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Write a crisp enterprise task description and 3 bulleted acceptance criteria in ${langLabel} for task title: "${input.title}"${input.projectName ? ` (Project: ${input.projectName})` : ''}.`,
    config: {
      systemInstruction: 'Return only the structured task description and acceptance criteria. Keep it concise (under 140 words).',
    },
  });
  return {
    configured: true,
    description: response.text?.trim() || '',
  };
}

export async function generateWeeklyProductivityAI(
  apiKey: string | undefined,
  input: {
    companyName: string;
    totalTasks: number;
    doneTasks: number;
    inProgressTasks: number;
    overdueTasks: number;
    meetingsCount: number;
    attendanceHours: number;
    activeEmployees: number;
    lang: 'ar' | 'en';
  }
): Promise<{ configured: boolean; report: string }> {
  const completionRate = input.totalTasks > 0 ? Math.round((input.doneTasks / input.totalTasks) * 100) : 0;

  if (!isGeminiConfigured(apiKey)) {
    const fallback =
      input.lang === 'ar'
        ? `تقرير الإنتاجية الأسبوعي — ${input.companyName}\n• نسبة إنجاز المهام: ${completionRate}% (${input.doneTasks} من ${input.totalTasks} مهمة مكتملة)\n• المهام قيد التنفيذ: ${input.inProgressTasks} | المتأخرة: ${input.overdueTasks}\n• الاجتماعات المسجلة: ${input.meetingsCount} | ساعات الحضور: ${input.attendanceHours} ساعة\n• التوصية: التركيز على إغلاق المهام المتأخرة وتوزيع المهام قيد المراجعة على ${input.activeEmployees} موظفين نشطين.`
        : `Weekly Productivity Brief — ${input.companyName}\n• Task Completion: ${completionRate}% (${input.doneTasks} of ${input.totalTasks} completed)\n• In Progress: ${input.inProgressTasks} | Overdue: ${input.overdueTasks}\n• Meetings Held: ${input.meetingsCount} | Logged Attendance: ${input.attendanceHours}h\n• Focus: Prioritize resolving ${input.overdueTasks} overdue tasks across ${input.activeEmployees} active team members.`;
    return { configured: false, report: fallback };
  }

  const ai = createGeminiClient(apiKey!);
  const langLabel = input.lang === 'ar' ? 'Arabic' : 'English';
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Generate an executive weekly productivity summary in ${langLabel} for ${input.companyName} based strictly on these real metrics:\n- Total Tasks: ${input.totalTasks}\n- Completed Tasks: ${input.doneTasks} (${completionRate}%)\n- In Progress: ${input.inProgressTasks}\n- Overdue Tasks: ${input.overdueTasks}\n- Meetings: ${input.meetingsCount}\n- Attendance Hours: ${input.attendanceHours}\n- Active Employees: ${input.activeEmployees}`,
    config: {
      systemInstruction: 'Cite only the provided numbers. Do not invent metrics. Provide 3 actionable recommendations.',
    },
  });
  return {
    configured: true,
    report: response.text?.trim() || '',
  };
}

export async function summarizeSearchAI(
  apiKey: string | undefined,
  input: {
    query: string;
    matchesSummary: string;
    lang: 'ar' | 'en';
  }
): Promise<{ configured: boolean; answer: string }> {
  if (!isGeminiConfigured(apiKey)) {
    return {
      configured: false,
      answer:
        input.lang === 'ar'
          ? 'تم عرض نتائج البحث المطابقة مباشرة من قاعدة بيانات مساحة العمل.'
          : 'Showing direct matching records from your company workspace database.',
    };
  }
  const ai = createGeminiClient(apiKey!);
  const langLabel = input.lang === 'ar' ? 'Arabic' : 'English';
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `User searched workspace for: "${input.query}". Based strictly on these matched items, give a 2-sentence answer in ${langLabel}:\n${input.matchesSummary}`,
    config: {
      systemInstruction: 'Be concise and reference only the provided matched records.',
    },
  });
  return {
    configured: true,
    answer: response.text?.trim() || '',
  };
}
