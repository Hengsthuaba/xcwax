# xcwax

Recommends Swix wax for cross-country skiing from the weather at the skier's location: grip wax for classic, glide wax for classic and skating.

## Language

### Modes

**Grip mode**:
The recommendation of a **Grip wax** (and whether a **Binder** is needed) for the **Grip zone** of classic skis.
_Avoid_: kick mode, classic mode

**Glide mode**:
The recommendation of a **Glide wax** for the **Glide zones** of classic skis or the whole base of skate skis.
_Avoid_: speed mode, skate mode

**Technique**:
Classic or skate. Classic gets a **Glide wax** and a **Grip wax** recommendation together; skate gets a **Glide wax** only.
_Avoid_: style, discipline

### Snow

**Snow class**:
The surface condition the recommendation is based on: exactly one of **New snow**, **Transformed snow**, **Wet snow**, **Icy snow**.
_Avoid_: snow type, snow condition

**New snow**:
Snow that fell recently and hasn't thawed since; its crystals are still sharp or fine-grained. Includes fine-grained snow.
_Avoid_: fresh snow, powder, fine-grained (as a separate class)

**Transformed snow**:
Older dry snow that stayed below freezing; its crystals have rounded off.
_Avoid_: old snow, settled snow

**Wet snow**:
Snow at or above melting, or that went through rain or melt-freeze cycles into coarse grains.
_Avoid_: slush, spring snow, corn

**Icy snow**:
Snow that thawed or took rain and then froze hard, with no **New snow** on top.
_Avoid_: ice, crust, hardpack

**Warning flag**:
A note shown next to a recommendation that never changes which wax is recommended; currently **Falling snow**, **Humid air near 0 °C** and **Little natural snow**.
_Avoid_: alert, modifier

**Falling snow**:
A **Warning flag**, not a **Snow class**: snow is falling at **Ski time**, so a **Hard wax** near 0 °C may ice up.
_Avoid_: snowing (as a class)

**Humid air near 0 °C**:
A **Warning flag**: humid air close to freezing, where Swix says hard wax needs dry air to work.
_Avoid_: wet air, high humidity

**Significant snowfall**:
A snowfall deep enough to cover the old surface; weather before the most recent one doesn't affect the **Snow class**.
_Avoid_: fresh snow, dusting

**Thaw**:
A period when the snow surface melts, from air above freezing or rain on snow; followed by a hard freeze it produces **Icy snow**.
_Avoid_: melt, warm spell

**Ski time**:
The hour the skier will be on snow; the recommendation is for this hour, using history plus forecast up to it.
_Avoid_: now, race time, session

**Ski-time temperature**:
The air temperature in the shade at **Ski time**; every wax range is matched against it.
_Avoid_: snow temperature, temp

**Override**:
A one-off correction by the skier of the **Ski-time temperature** or the **Snow class**; it's dropped when place or **Ski time** changes.
_Avoid_: setting, manual mode

**Little natural snow**:
A **Warning flag**: the weather model sees almost no snow on the ground, as on machine-made trails, which behave like **Transformed snow** or **Icy snow**.
_Avoid_: no snow, artificial snow (as a class)

### Place

**Place**:
A named point the skier skis from, with its **Trail elevation**; saved places are kept on the device.
_Avoid_: location, spot, venue

**Trail elevation**:
The elevation the skier actually skis at, entered by the skier and saved per place; weather is adjusted to it.
_Avoid_: altitude, height

**Grid elevation**:
The elevation the weather model assumes for a place, which can differ from the **Trail elevation** by hundreds of metres.
_Avoid_: model height, station elevation

### Ski zones

**Grip zone**:
The section of a classic ski's base under the foot that touches the snow when weighted, giving grip on the kick.
_Avoid_: kick zone, wax pocket

**Glide zone**:
Any part of a ski base outside the **Grip zone**; on skate skis, the whole base.
_Avoid_: tips and tails

### Wax

**Grip wax**:
Any wax applied to the **Grip zone**: a **Hard wax**, a **Klister**, or a **Binder**.
_Avoid_: kick wax

**Hard wax**:
A solid **Grip wax** for dry snow: **New snow** or dry **Transformed snow**, each with its own temperature range.
_Avoid_: stick wax, kick wax

**Klister**:
A sticky, liquid-like **Grip wax** for **Wet snow** and **Icy snow**, where a **Hard wax** gives no grip.

**Binder**:
A base layer under a **Hard wax** or **Klister** that keeps it from wearing off on abrasive snow.
_Avoid_: base wax, primer

**Wax colour**:
The colour word in a product's name (blue, violet, red, …); it hints at the temperature range and tints the result.
_Avoid_: colour code, temperature colour

**Slipping**:
A **Grip wax** too hard (too cold) for the snow, giving no grip on the kick; the fix is a warmer wax.
_Avoid_: no kick, bad grip

**Icing**:
A **Grip wax** too soft (too warm) for the snow, so snow sticks to the **Grip zone**; the fix is a colder wax.
_Avoid_: clumping, balling, sticking

**Base klister**:
A **Binder** for **Klister**: the thin first layer that holds the **Klister** on the base.
_Avoid_: klister binder, ground klister

**Glide wax**:
Wax applied to **Glide zones** to cut friction; chosen by snow temperature.
_Avoid_: speed wax, ski wax

**Wax line**:
A Swix series in one form, for example PS solid, PS liquid, HS solid, V, VP or KX klister. Each line holds several products covering different temperatures.
_Avoid_: product family, series, range

**Wax library**:
Every Swix product the app knows about, grouped by **Wax line**.
_Avoid_: catalogue, product list

**Wax box**:
The products a skier owns, picked from the **Wax library** by **Wax line** with single products unticked; recommendations only show products in it.
_Avoid_: kit, my waxes, inventory
