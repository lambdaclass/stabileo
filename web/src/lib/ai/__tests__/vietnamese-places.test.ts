import { describe, expect, it } from 'vitest';
import { PROVINCES, districtsOf, seismicPlaceOf, windPlaceOf } from '../../codes/vietnam/places';
import { vietnameseSeismicPlace, vietnameseWindPlace } from '../site/places';

describe('the Vietnamese places the assistant finds', () => {
  it.each([
    ['Hà Nội', 'Hà Nội/Quận Hoàn Kiếm', 0.95], ['Hanoi, Vietnam', 'Hà Nội/Quận Hoàn Kiếm', 0.95], ['Đà Nẵng', 'Đà Nẵng/Quận Hải Châu', 1.25], ['Da Nang', 'Đà Nẵng/Quận Hải Châu', 1.25],
    ['Hải Phòng', 'Hải Phòng/Quận Hồng Bàng', 1.55], ['Thủy Nguyên, Hải Phòng', 'Hải Phòng/Huyện Thủy Nguyên', 1.25], ['Ho Chi Minh City', 'Hồ Chí Minh/Quận 1', 0.95],
    ['Yên Định, Thanh Hóa', 'Thanh Hóa/Huyện Yên Định', 1.25],
  ])('%s', (said, district, w0) => {
    expect(vietnameseSeismicPlace(said)).toBe(district);
    expect(windPlaceOf(vietnameseWindPlace(said))?.w0).toBe(w0);
  });
  it('a place elsewhere, or a district of several provinces, finds nothing', () => {
    for (const said of ['Paris', '', 'Huyện Châu Thành']) expect(vietnameseSeismicPlace(said)).toBeUndefined();
  });
  it('a district split by commune is left for the person', () => {
    expect(vietnameseSeismicPlace('Mỹ Đức, Hà Nội')).toBe('Hà Nội/Huyện Mỹ Đức');
    expect(vietnameseWindPlace('Mỹ Đức, Hà Nội')).toBeUndefined();
  });
  it('every district named with its province is found as itself', () => {
    const wrong = PROVINCES.flatMap((p) => districtsOf(p).filter((d) => vietnameseSeismicPlace(`${d}, ${p}`) !== `${p}/${d}`).map((d) => `${p}/${d}`));
    expect(wrong).toEqual([]);
  });
  it('most districts have their wind zone, and the capital of every province', () => {
    const all = PROVINCES.flatMap((p) => districtsOf(p).map((d) => vietnameseWindPlace(`${d}, ${p}`)));
    const found = all.filter((k) => windPlaceOf(k)).length;
    expect(found / all.length).toBeGreaterThan(0.75);
    expect(PROVINCES.filter((p) => !seismicPlaceOf(vietnameseSeismicPlace(p)))).toEqual([]);
  });
});
