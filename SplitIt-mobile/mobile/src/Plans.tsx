import React from "react";
import { View, Pressable, useWindowDimensions } from "react-native";
import { ScrollView } from "./keyboard";
import { Text as RNText } from "./font";
import { ArrowLeft, Check, Sparkles, UserRound, Users } from "lucide-react-native";
import { Txt, useUI } from "./ui";
import { BackButton, shadow, pageStyle } from "./kit";

/** Pretplate — isti izgled i redoslijed kao web stranica /subscriptions (Pro+ istaknut, zatim Pro, Besplatno). */
export function Plans({ onHome }: { onHome: () => void }) {
  const { c, t } = useUI();
  const width = useWindowDimensions().width;
  const wide = useWindowDimensions().width >= 850;
  const daily = (n: number) => t("Do {count} prijenosa slika dnevno za AI prepoznavanje", "Up to {count} image uploads per day for AI recognition").replace("{count}", String(n));
  const weekly = (n: number) => t("Do {count} prijenosa slika tjedno", "Up to {count} image uploads per week").replace("{count}", String(n));
  const plans = [
    { name: "Pro+", featured: true, description: t("Najviše prostora za prepoznavanje računa.", "The most room for receipt recognition."), features: [daily(10), weekly(30)] },
    { name: "Pro", description: t("Više prepoznavanja računa za svakodnevne potrebe.", "More receipt recognition for everyday use."), features: [daily(2), weekly(10)] },
    { name: t("Besplatno", "Free"), description: t("Osnovne značajke za dijeljenje troškova s grupom.", "Core features for sharing expenses with your group."), features: [t("Osnovne značajke SplitIt aplikacije", "Core SplitIt features"), t("Bez naknade za pretplatu", "No subscription fee")] },
  ];
  return (
    <ScrollView contentContainerStyle={[pageStyle(width), { gap: 12 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <BackButton chevron label={t("Početna", "Home")} onPress={onHome} />
        <RNText style={{ flex: 1, textAlign: "center", fontSize: 17, fontWeight: "800", color: c.ink }}>{t("Pretplate", "Subscriptions")}</RNText>
        <View style={{ width: 44 }} />
      </View>
      <Txt bold size={24} style={{ letterSpacing: -0.5 }}>{t("Odaberite plan", "Choose a plan")}</Txt>
      <Txt muted size={13}>{t("Usporedite planove SplitIt pretplate. Pretplate su zasad informativne i još se ne mogu kupiti.", "Compare SplitIt subscription plans. These plans are informational only and are not available to purchase yet.")}</Txt>
      <View accessibilityLabel={t("Odaberite plan", "Choose a plan")} style={{ flexDirection: wide ? "row" : "column", gap: 14 }}>
        {plans.map((p) => (
          <View key={p.name} style={[p.featured ? {} : shadow, {
            flex: wide ? 1 : undefined, minWidth: 0, borderRadius: 22, padding: 20, gap: 12,
            backgroundColor: p.featured ? c.tint : c.card, borderWidth: p.featured ? 2 : 0, borderColor: c.accent,
          }]}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <Txt bold size={22}>{p.name}</Txt>
              {p.featured && (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: c.accent, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                  <Sparkles size={13} color={c.onAccent ?? "#fff"} />
                  <Txt bold size={12} style={{ color: c.onAccent ?? "#fff" }}>{t("Preporučeno", "Recommended")}</Txt>
                </View>
              )}
            </View>
            <Txt muted>{p.description}</Txt>
            <View style={{ marginTop: wide ? "auto" : 4, borderTopWidth: 1, borderColor: c.line, paddingTop: 10, gap: 6 }}>
              {p.features.map((f) => (
                <View key={f} style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                  <Check size={17} color={c.accent} style={{ marginTop: 2 }} />
                  <Txt size={14} style={{ flex: 1 }}>{f}</Txt>
                </View>
              ))}
            </View>
          </View>
        ))}
      </View>
      <View style={[shadow, { backgroundColor: c.card, borderRadius: 22, padding: 20, gap: 12 }]}>
        <Txt bold size={20}>{t("Odaberite način pretplate", "Choose a subscription type")}</Txt>
        <Txt muted>{t("Kada pretplate budu dostupne, moći ćete odabrati odnosi li se plan na pojedinog korisnika ili cijelu grupu.", "When subscriptions become available, you will be able to choose whether a plan applies to an individual user or the whole group.")}</Txt>
        <View style={{ flexDirection: wide ? "row" : "column", gap: 12 }}>
          {([[t("Pretplata po korisniku", "Per-user subscription"), UserRound], [t("Pretplata po grupi", "Group subscription"), Users]] as const).map(([label, Icon]) => (
            <View key={label} style={{ flex: wide ? 1 : undefined, flexDirection: "row", alignItems: "center", gap: 12, padding: 18, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.bg }}>
              <Icon size={20} color={c.accent} />
              <Txt bold>{label}</Txt>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}
