"""Image briefs for the living-tier background screens (assets/art/screens). No setting or brand names: the image
generator refuses them. Prints {slug: prompt}."""
import json, sys
STYLE = ("Wide 16:9 background plate for a tabletop role-playing game screen. Digital concept-art painting, semi-realistic, "
         "of a gritty near-future megacity in the 2070s at night: neon magenta, cyan and amber light against deep blue-black "
         "shadow, wet reflective surfaces, light haze in the air. ")
RULES = (" No people and no animals. No readable lettering anywhere: signs and screens show only abstract glyphs and shapes. "
         "No moon and no sun in the sky: leave a clear patch of empty dark night sky in the upper right of the picture. "
         "Keep the middle of the picture calm and uncluttered, with detail pushed to the edges, because interface buttons "
         "will sit over the centre. No border, no watermark, no caption.")
SCENES = {
 "street": "Scene: looking out from a makeshift shelter at the dead end of an alley. A tarp and cardboard lean-to against a graffiti-covered concrete wall on the left, a shopping cart of belongings, an oil drum fire giving warm orange light on the right, puddles, steam from a vent. Beyond the alley mouth, enormous megabuilding towers rise into the sky.",
 "vehicle": "Scene: the view from the back seat of an old parked car someone lives in. A sleeping bag, a duffel and takeout cartons on the seats at the edges of the frame, the dashboard glowing faintly, raindrops on the wide windshield. Through the windshield: the edge of an empty rooftop car park and the neon skyline beyond.",
 "ship": "Scene: inside the cabin of a small liveaboard cabin cruiser moored in an industrial harbour. A narrow bunk on the left, a compact galley counter on the right, worn wood and plastic fittings, a warm lamp. A wide cabin window fills the middle and looks over dark water to cargo cranes and the lit megacity skyline.",
 "cube": "Scene: inside a capsule-hotel sleeping cube, a cramped moulded-plastic pod barely larger than its thin mattress, with a small built-in screen, a reading light and scuffed walls. The open hatch at the foot of the bed looks across a narrow light well at stacked rows of identical glowing pods, with a strip of night sky above them.",
 "pod": "Scene: a tiny one-room apartment in a megabuilding. A fold-down bed on the left, a kitchenette with a rice cooker on the right, exposed conduits and vents along the ceiling, cluttered shelves. One large window with half-open blinds in the middle looks out at neighbouring megabuilding towers covered in glowing holographic adverts.",
 "studio": "Scene: a modest studio apartment, tidy but worn. A bed in the left corner, a small sofa and a low table, a kitchenette on the right with a noodle box on the counter, a potted plant, a string of warm lights. A floor-to-ceiling window in the middle looks out over mid-rise rooftops to the neon skyline.",
 "twobed": "Scene: the living room of a comfortable two-bedroom apartment in a mid-rise block. An L-shaped sofa on the left, a kitchen island with bar stools on the right, a wall screen, two bedroom doors ajar with soft light, framed prints. A wide window wall in the middle looks over the city at night.",
 "conapt": "Scene: an upscale corporate apartment high in a tower. Minimalist designer furniture, a polished dark stone floor reflecting indirect light strips, a bar counter on the right, a single sculptural lamp on the left. A floor-to-ceiling glass wall in the middle gives a sweeping high view over the glowing city.",
 "penthouse": "Scene: a luxury penthouse at the top of a skyscraper. Double-height glass walls, a sunken lounge with a fire table on the left, a grand piano on the right, and outside on the terrace an infinity pool glowing turquoise. The city lies far below and the sky is wide and open.",
 "estate": "Scene: the terrace of a modernist hillside mansion in a wealthy gated estate above the city. The villa with warm lit windows on the left, a lit swimming pool, manicured hedges and palm trees on the right. The megacity glows in the valley far below under a wide open night sky.",
}
json.dump({k: STYLE + v + RULES for k, v in SCENES.items()}, sys.stdout, ensure_ascii=False, indent=1)
