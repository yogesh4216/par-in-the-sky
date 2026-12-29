import { seededRandom } from '../robots/random.ts';

/** Nobody types a name. Every combination of these two lists has to be friendly. */
const FIRST = [
  'Brave', 'Breezy', 'Bright', 'Bouncy', 'Bubbly', 'Calm', 'Cheerful', 'Clever', 'Cosmic', 'Cozy', 'Curious', 'Daring', 'Dizzy', 'Dreamy', 'Fancy', 'Fearless',
  'Fluffy', 'Friendly', 'Fuzzy', 'Gentle', 'Giddy', 'Golden', 'Happy', 'Humble', 'Jazzy', 'Jolly', 'Kind', 'Lively', 'Lucky', 'Mellow', 'Merry', 'Mighty',
  'Nimble', 'Noble', 'Patient', 'Peppy', 'Playful', 'Plucky', 'Polite', 'Proud', 'Quick', 'Quiet', 'Royal', 'Salty', 'Shiny', 'Sleepy', 'Snappy', 'Sneaky',
  'Speedy', 'Spicy', 'Starry', 'Sunny', 'Swift', 'Tidy', 'Tiny', 'Wandering', 'Wise', 'Witty', 'Wobbly', 'Zesty',
] as const;
const SECOND = [
  'Alpaca', 'Badger', 'Beaver', 'Bison', 'Capybara', 'Cheetah', 'Chipmunk', 'Crab', 'Dolphin', 'Falcon', 'Ferret', 'Flamingo', 'Fox', 'Gecko', 'Giraffe', 'Goose',
  'Hamster', 'Hedgehog', 'Heron', 'Koala', 'Lemur', 'Llama', 'Lobster', 'Lynx', 'Marmot', 'Meerkat', 'Moose', 'Narwhal', 'Ocelot', 'Octopus', 'Otter', 'Owl',
  'Panda', 'Panther', 'Parrot', 'Pelican', 'Penguin', 'Puffin', 'Quokka', 'Rabbit', 'Raccoon', 'Seal', 'Sparrow', 'Squirrel', 'Swan', 'Tiger', 'Toucan', 'Turtle',
  'Walrus', 'Yak',
] as const;

/** No person ever gets one of these, so a robot's name gives it away. */
const ROBOT_FIRST = ['Bionic', 'Bolted', 'Brass', 'Chrome', 'Clockwork', 'Copper', 'Digital', 'Electric', 'Robo', 'Rusty', 'Steel', 'Tin'] as const;

export const NAME_COUNT = FIRST.length * SECOND.length;

/** The n-th name of a day. The first 3,000 names of a day are all different. */
export function nameFor(day: number, n: number): string {
  const random = seededRandom(day);
  const start = Math.floor(random() * NAME_COUNT);
  // A step that shares no factor with 3,000 visits every combination once.
  const steps = [1231, 1427, 1613, 1789, 1951, 2137, 2339, 2543];
  const place = (start + n * steps[Math.floor(random() * steps.length)]!) % NAME_COUNT;
  return `${FIRST[place % FIRST.length]} ${SECOND[Math.floor(place / FIRST.length)]}`;
}

/** The n-th robot's name. The first 600 are all different. */
export function robotName(n: number): string {
  const place = (n * 167) % (ROBOT_FIRST.length * SECOND.length);
  return `${ROBOT_FIRST[place % ROBOT_FIRST.length]} ${SECOND[Math.floor(place / ROBOT_FIRST.length)]}`;
}
