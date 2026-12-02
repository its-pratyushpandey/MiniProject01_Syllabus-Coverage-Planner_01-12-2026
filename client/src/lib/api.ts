import axios from 'axios'

export const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || '/api'

export const api = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  timeout: 60_000,
})

export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) return error.response?.data?.error || error.message || 'The request could not be completed.'
  return error instanceof Error ? error.message : 'Something went wrong.'
}

export type User = {
  id: string
  name: string
  email: string
  role: 'student' | 'admin'
  course?: string
  institution?: { id: string; name: string; code: string } | null
  plan?: 'free' | 'pro'
  dailyStudyHours: number
}
export type Syllabus = { _id: string; title: string; institution?: string; institutionId?: string | null; description?: string; examDate?: string; topicCount?: number; progress?: number; paperCount?: number }
export type Topic = { _id: string; subject: string; unit?: string; name: string; difficulty: 'easy' | 'medium' | 'hard'; priority: 'high' | 'important' | 'medium' | 'low'; status: 'pending' | 'in-progress' | 'completed'; completion: number; estimatedMinutes: number; marks: number; categorizedBy?: { _id?: string; name: string } | null; updatedAt?: string; historicalFrequency?: number; historicalMarks?: number; quizAccuracy?: number | null }
export type Paper = { _id: string; title?: string; originalName: string; subject: string; year?: number; questions: Array<{ _id: string; number?: string; text: string; marks: number; type: string; topicIds: string[]; suggestedTopic?: string; mappingConfidence?: number }>; extractionStatus: string }

export const priorityLabels: Record<Topic['priority'], string> = {
  high: 'High priority',
  important: 'Scoring / weightage',
  medium: 'Medium',
  low: 'Less important',
}

export const authApi = {
  me: () => api.get<{ user: User }>('/auth/me').then((r) => r.data.user),
  login: (email: string, password: string) => api.post<{ user: User }>('/auth/login', { email, password }).then((r) => r.data.user),
  register: (input: {
    name?: string
    email: string
    password: string
    confirmPassword?: string
    role: User['role']
    course?: string
    institutionCode?: string
  }) => api.post<{ user: User }>('/auth/register', input).then((r) => r.data.user),
  logout: () => api.post('/auth/logout'),
}
