import appJson from '../app.json';

describe('app.json', () => {
  it('locks the app to portrait, since compass heading is measured from the top edge of the phone', () => {
    expect(appJson.expo.orientation).toBe('portrait');
  });
});
