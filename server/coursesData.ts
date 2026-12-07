import type { Course } from '../src/types/academy.ts';

export const COURSES_CATALOG: Course[] = [
  {
    id: 'smm-101',
    code: 'PDC 101',
    title: 'Social Media Marketing',
    subtitle:
      'Learn content strategy, audience growth, brand storytelling, paid social campaigns, and performance analytics.',
    category: 'Marketing',
    level: 'Foundational',
    instructor: 'Aliza Jamal',
    instructorRole: 'Course Director · Al-Kawthar University PDC',
    estimatedHours: 12,
    feeAmount: 5000,
    batchName: 'Spring Term',
    totalWeeks: 8,
    timelineLabel: '8 Weeks',
    currentWeek: 1,
    announcementsCount: 0,
    imageUrl: '/src/assets/images/course_product_design_1796459080870.jpg',
    accentPattern: 'editorial',
    week1Video: null,
    resources: [],
    modules: [
      {
        id: 'smm101-w1',
        title: 'Week 1',
        description: 'Social Media Marketing Week 1 lecture video and foundation overview.',
        lessons: [
          {
            id: 'smm101-w1-l1',
            title: 'Week 1 · Introduction to Social Media Marketing',
            durationMinutes: 25,
            type: 'lecture',
            summary:
              'Understand social media platforms, audience personas, content pillars, and campaign goals.',
            keyTakeaways: [
              'Define target audience personas and platform roles.',
              'Plan consistent content calendars aligned with brand goals.',
              'Track engagement, reach, and conversion metrics.',
            ],
            contentBlocks: [
              {
                heading: 'Week 1 Overview',
                body: 'Watch the Week 1 lecture video above once uploaded by your instructor or administrator, then mark this lesson complete.',
              },
            ],
          },
        ],
      },
    ],
    quiz: {
      id: 'smm101-quiz',
      title: 'Social Media Marketing Assessment',
      passingScore: 70,
      questions: [
        {
          id: 'smm101-q1',
          prompt: 'What is the primary purpose of defining content pillars in social media marketing?',
          options: [
            'Posting random updates without a schedule',
            'Organizing recurring themes that serve audience interests and brand goals',
            'Avoiding engagement tracking',
            'Using only one headline across every post',
          ],
          correctIndex: 1,
          explanation:
            'Content pillars create consistent value for your audience and streamline campaign planning.',
        },
      ],
    },
  },
];
