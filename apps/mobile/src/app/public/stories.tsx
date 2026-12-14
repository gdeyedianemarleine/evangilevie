import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Animated, Easing, StyleSheet, Platform } from 'react-native';
import Svg, { Path, Circle, Rect, G } from 'react-native-svg';
import { Explore, s, Picks } from '../../components/ui/Explore';
import { Button } from '../../components/ui/Button';
import { AnimatedEntrance } from '../../components/motion/AnimatedEntrance';

const stories = [
  {
    title: 'Noé et la colombe',
    ref: 'Genèse 8.6–22 et 9.12–17',
    pages: [
      [
        'La pluie a cessé. Noé ouvre la fenêtre de l’arche. Où la petite colombe pourra-t-elle se poser ?',
        'Noé envoie une colombe pour savoir si les eaux ont baissé. Elle ne trouve pas de terre et il la recueille.',
        'Après le déluge, Noé ne se précipite pas hors de l’arche. Il observe, envoie un oiseau, puis tend la main à la colombe qui revient.',
      ],
      [
        'Sept jours plus tard, la colombe revient avec une feuille d’olivier dans son bec !',
        'Une semaine passe. Cette fois, la colombe rapporte une feuille fraîche. Ce petit signe annonce un grand changement.',
        'L’attente se mesure en semaines. Une simple feuille suffit pour apprendre à Noé que les eaux se sont retirées.',
      ],
      [
        'Dieu place son arc dans le ciel. Il rappelle sa promesse à tous les êtres vivants.',
        'La terre sèche enfin. Dieu fait alliance avec Noé et les êtres vivants. L’arc dans la nuée en est le signe. Quel signe te rend espoir ?',
        'Après la sortie de l’arche, Dieu inclut les générations futures et tout être vivant dans son alliance. Que nous confie cette promesse ?',
      ],
    ],
  },
  {
    title: 'La tempête apaisée',
    ref: 'Marc 4.35–41',
    pages: [
      [
        'Le soir tombe. Jésus et ses amis montent dans une barque pour traverser le lac.',
        'Après une journée à enseigner, Jésus propose aux disciples de rejoindre l’autre rive. D’autres barques les suivent.',
        'Le départ a lieu le soir, à l’initiative de Jésus. À l’arrière de la barque, il s’endort sur un coussin.',
      ],
      [
        'Le vent souffle fort. De grosses vagues remplissent la barque. Ses amis réveillent Jésus.',
        'Les vagues passent par-dessus le bord. Les disciples ont peur et demandent à Jésus s’il se soucie de leur sort.',
        'La peur prend la forme d’un reproche. Les disciples interprètent le sommeil de Jésus comme de l’indifférence.',
      ],
      [
        'Jésus parle au vent et à la mer. Tout devient calme. Quand tu as peur, à qui peux-tu parler ?',
        'Le vent tombe à la parole de Jésus. Les disciples se demandent qui il est pour que même la mer lui obéisse. Et toi ?',
        'Au grand calme succède une grande crainte. La question finale porte sur l’identité de Jésus. Comment cette traversée éclaire-t-elle notre confiance ?',
      ],
    ],
  },
  {
    title: 'La graine de moutarde',
    ref: 'Marc 4.30–32',
    pages: [
      [
        'Jésus parle d’une toute petite graine. On la sème dans la terre.',
        'Pour parler du royaume de Dieu, Jésus choisit une image de la vie quotidienne, une minuscule graine de moutarde.',
        'Comment représenter le royaume de Dieu ? Jésus invite à regarder une semence dont la taille semble insignifiante.',
      ],
      [
        'La graine pousse et de grandes branches apparaissent.',
        'La plante devient plus grande que les autres plantes du potager. Une petite semence peut changer tout le paysage.',
        'Le contraste entre le commencement et la croissance surprend. Le royaume ne se mesure pas à l’apparence de ses débuts.',
      ],
      [
        'Les oiseaux trouvent de l’ombre sous les branches. Quel petit geste gentil peux-tu faire ?',
        'Des oiseaux peuvent maintenant s’abriter à son ombre. Quel geste simple rendrait ton groupe plus accueillant ?',
        'La parabole s’achève sur l’abri offert aux oiseaux. À qui la croissance de notre communauté offre-t-elle une place ?',
      ],
    ],
  },
];
function Scene({ story, page, playing }: { story: number; page: number; playing: boolean }) {
  const motion = useRef(new Animated.Value(0)).current;
  const storm = story === 1 && page === 1,
    tree = story === 2;
  useEffect(() => {
    if (!playing) return;
    const loop = Animated.loop(
      Animated.sequence(
        [1, 0].map((toValue) =>
          Animated.timing(motion, {
            toValue,
            duration: storm ? 900 : 2400,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: Platform.OS !== 'web',
          }),
        ),
      ),
    );
    loop.start();
    return () => loop.stop();
  }, [playing, storm, motion]);
  const tilt = (value: number) =>
    motion.interpolate({ inputRange: [0, 1], outputRange: [-value + 'deg', value + 'deg'] });
  return (
    <View
      style={{
        width: '100%',
        aspectRatio: 1.7,
        overflow: 'hidden',
        borderRadius: 22,
        backgroundColor: storm ? '#394767' : page === 2 ? '#FFDFAC' : '#A2D8EF',
      }}
    >
      <Svg width="100%" height="100%" viewBox="0 0 340 200">
        <Circle cx={page === 2 ? 72 : 260} cy={storm ? 150 : 49} r={32} fill="#FFB94D" />
        {story === 0 &&
          page === 2 &&
          ['#EB8069', '#FFB039', '#FDE598', '#72BE95', '#70A4DE'].map((color, i) => (
            <Path
              key={color}
              d={'M30 ' + (155 + i * 7) + ' A140 126 0 0 1 310 ' + (155 + i * 7)}
              strokeWidth={8}
              stroke={color}
              fill="none"
            />
          ))}
        <Path d="M0 143 L68 76 130 136 234 86 340 144V200H0Z" fill={storm ? '#263653' : '#71979B'} />
        <Path d="M0 146 Q65 126 135 146 T340 145V200H0Z" fill={tree ? '#70903F' : '#2E81AC'} />
      </Svg>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            transform: tree
              ? [{ rotate: tilt(2) }]
              : [
                  { translateY: Animated.multiply(motion, storm ? -15 : -5) },
                  { rotate: tilt(storm ? 10 : 2) },
                ],
          },
        ]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 340 200">
          {tree ? (
            page === 0 ? (
              <Circle cx={170} cy={144} r={6} fill="#743C1D" />
            ) : (
              <G>
                <Path
                  d="M170 165Q159 123 175 65M168 114L124 85M170 105L213 74"
                  stroke="#634325"
                  strokeWidth={10}
                  fill="none"
                />
                {[123, 170, 217].map((x, i) => (
                  <Circle
                    key={x}
                    cx={x}
                    cy={i === 1 ? 57 : 76}
                    r={page === 2 ? 47 : 25}
                    fill={i === 1 ? '#276955' : '#408355'}
                  />
                ))}
              </G>
            )
          ) : (
            <G>
              {story === 0 ? (
                <G>
                  <Rect x={113} y={95} width={114} height={41} fill="#DCA467" />
                  <Path d="M94 96L162 61 241 96Z" fill="#874836" />
                  <Rect x={150} y={100} width={28} height={29} fill="#482D29" />
                </G>
              ) : (
                <G>
                  <Path d="M157 137V36" stroke="#513223" strokeWidth={5} />
                  <Path d="M165 41L238 118H165Z" fill="#FFF4D5" />
                  <Path d="M149 65L94 119H149Z" fill="#F5B76D" />
                </G>
              )}
              <Path d="M73 126H265L230 164H112Z" fill="#804936" />
              <Path d="M73 126H265" stroke="#EFBE72" strokeWidth={7} />
            </G>
          )}
        </Svg>
      </Animated.View>
      {!tree && (
        <Animated.View
          style={[StyleSheet.absoluteFill, { transform: [{ translateX: Animated.multiply(motion, -28) }] }]}
        >
          <Svg width="110%" height="100%" viewBox="0 0 374 200">
            <Path fill="#175779" d="M0 158Q31 141 65 158T130 158T195 158T260 158T325 158T390 158V200H0Z" />
          </Svg>
        </Animated.View>
      )}
      {(story === 0 || (tree && page === 2)) && (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              transform: [
                { translateX: Animated.multiply(motion, page === 1 ? -78 : 74) },
                { translateY: Animated.multiply(motion, 14) },
              ],
            },
          ]}
        >
          <Svg width="100%" height="100%" viewBox="0 0 340 200">
            <G x={page === 1 ? 224 : 83} y={44}>
              <Path d="M-23 1Q-6 -4 0 7Q8 -7 24 -5Q11 0 3 14L-4 13Z" fill="white" />
              {page === 1 && <Path d="M0 14Q-19 11 -17 21Q-9 24 0 14" fill="#246D47" />}
            </G>
          </Svg>
        </Animated.View>
      )}
    </View>
  );
}
export default function Stories() {
  const [age, setAge] = useState(0),
    [story, setStory] = useState(0),
    [page, setPage] = useState(0),
    [play, setPlay] = useState(true);
  const item = stories[story];
  useEffect(() => {
    if (!play) return;
    const id = setTimeout(
      () => {
        if (page < 2) setPage(page + 1);
        else setPlay(false);
      },
      age === 0 ? 10500 : 15000,
    );
    return () => clearTimeout(id);
  }, [story, age, page, play]);
  return (
    <Explore title="Récits animés">
      <Picks items={['Enfants', 'Jeunes', 'Adultes']} index={age} choose={setAge} />
      <Picks
        items={stories.map((x) => x.title)}
        index={story}
        choose={(i) => {
          setStory(i);
          setPage(0);
          setPlay(true);
        }}
      />
      <Scene story={story} page={page} playing={play} />
      <AnimatedEntrance key={story + '-' + page + '-' + age}>
        <View style={s.card}>
          <Text style={s.label}>
            {item.ref} · {page + 1} / 3
          </Text>
          <Text style={s.heading}>{item.pages[page][age]}</Text>
        </View>
      </AnimatedEntrance>
      <Picks
        items={['Précédent', play ? 'Pause' : 'Lecture', page === 2 ? 'Rejouer' : 'Suivant']}
        index={1}
        choose={(i) => {
          if (i === 1) setPlay(!play);
          else if (i === 0) setPage(Math.max(0, page - 1));
          else {
            setPage((page + 1) % 3);
            setPlay(true);
          }
        }}
      />
      <Button
        variant="outline"
        title="Récit suivant"
        onPress={() => {
          setStory((story + 1) % stories.length);
          setPage(0);
          setPlay(true);
        }}
      />
    </Explore>
  );
}
