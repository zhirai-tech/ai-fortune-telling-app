import { describe, expect, it } from 'vitest';
import { createBaziChart } from '../../modules/bazi/engine.js';

function chart(date: string, time: string, gender: 'male' | 'female' | 'unspecified') {
  return createBaziChart({ date, time, timeKnown: true, gender });
}

describe('bazi da yun', () => {
  it('calculates forward/backward direction from year stem and gender', () => {
    const forward1990 = chart('1990-05-01', '08:00', 'male').daYun;
    const backward1990 = chart('1990-05-01', '08:00', 'female').daYun;
    const backward1987 = chart('1987-11-15', '12:00', 'male').daYun;
    const forward1987 = chart('1987-11-15', '12:00', 'female').daYun;
    expect(forward1990.direction).toBe('forward');
    expect(forward1990.directionBasis).toContain('阳年男命');
    expect(forward1990.note).toContain('流年/流月由独立模块计算');
    expect(backward1990.direction).toBe('backward');
    expect(backward1990.directionBasis).toContain('阳年女命');
    expect(backward1987.direction).toBe('backward');
    expect(backward1987.directionBasis).toContain('阴年男命');
    expect(forward1987.direction).toBe('forward');
    expect(forward1987.directionBasis).toContain('阴年女命');
  });

  it('matches independently calculated 1990 start ages and first steps', () => {
    const male = chart('1990-05-01', '08:00', 'male').daYun;
    expect(male.startAge).toEqual({ years: 1, months: 7, days: 2, hours: 23 });
    expect(male.startAt).toBe('1991-12-04 07:00:00');
    expect(male.targetJie?.name).toBe('立夏');
    expect(male.steps[0]).toMatchObject({
      index: 1,
      ganZhi: '辛巳',
      startAt: '1991-12-04',
      endAt: '2001-12-03',
    });

    const female = chart('1990-05-01', '08:00', 'female').daYun;
    expect(female.startAge).toEqual({ years: 8, months: 7, days: 23, hours: 22 });
    expect(female.startAt).toBe('1998-12-25 06:00:00');
    expect(female.targetJie?.name).toBe('清明');
    expect(female.steps[0]?.ganZhi).toBe('己卯');
  });

  it('matches independently calculated 1987 (different month) start ages', () => {
    const male = chart('1987-11-15', '12:00', 'male').daYun;
    expect(male.targetJie?.name).toBe('立冬');
    expect(male.startAge).toEqual({ years: 2, months: 4, days: 24, hours: 13 });
    expect(male.startAt).toBe('1990-04-09 01:00:00');
    expect(male.steps[0]?.ganZhi).toBe('庚戌');

    const female = chart('1987-11-15', '12:00', 'female').daYun;
    expect(female.targetJie?.name).toBe('大雪');
    expect(female.startAge).toEqual({ years: 7, months: 5, days: 29, hours: 8 });
    expect(female.startAt).toBe('1995-05-14 20:00:00');
    expect(female.steps[0]?.ganZhi).toBe('壬子');
  });

  it('produces 10 unique ordered steps for both directions', () => {
    for (const gender of ['male', 'female'] as const) {
      const dayun = chart('1990-05-01', '08:00', gender).daYun;
      expect(dayun.steps).toHaveLength(10);
      expect(new Set(dayun.steps.map((step) => step.ganZhi)).size).toBe(10);
      expect(dayun.steps.map((step) => step.index)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    }
  });

  it('uses the correct Jie around Li Chun and Jing Zhe boundaries', () => {
    const beforeLiChun = chart('2024-02-04', '16:00', 'male').daYun;
    const afterLiChun = chart('2024-02-04', '17:00', 'male').daYun;
    expect(beforeLiChun.direction).toBe('backward');
    expect(beforeLiChun.targetJie?.name).toBe('小寒');
    expect(afterLiChun.direction).toBe('forward');
    expect(afterLiChun.targetJie?.name).toBe('惊蛰');

    const beforeJingZhe = chart('2024-03-05', '10:00', 'male').daYun;
    const afterJingZhe = chart('2024-03-05', '11:00', 'male').daYun;
    expect(beforeJingZhe.targetJie?.name).toBe('惊蛰');
    expect(afterJingZhe.targetJie?.name).toBe('清明');
  });

  it('does not invent a start time or direction when data is missing', () => {
    const noTime = createBaziChart({
      date: '1990-05-01',
      timeKnown: false,
      gender: 'male',
    }).daYun;
    expect(noTime.available).toBe(false);
    expect(noTime.reason).toContain('出生时间未知');
    expect(noTime.steps).toHaveLength(0);

    const noGender = createBaziChart({ date: '1990-05-01', time: '08:00', timeKnown: true }).daYun;
    expect(noGender.available).toBe(false);
    expect(noGender.reason).toContain('性别未填写');
    expect(noGender.steps).toHaveLength(0);
  });
});
