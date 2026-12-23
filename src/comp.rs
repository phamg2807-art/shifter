//! Visual tree: tinted glass at the back, then web pages, then live blur patches, then the UI view.
use std::{cell::{Cell, RefCell}, collections::HashMap};
use windows::{
    core::*,
    Foundation::{IPropertyValue, PropertyValue, TimeSpan},
    Graphics::Effects::*,
    Graphics::{IGeometrySource2D, IGeometrySource2D_Impl},
    Win32::{
        Foundation::*,
        Graphics::Direct2D::{Common::*, *},
        System::WinRT::{Composition::ICompositorDesktopInterop, Graphics::Direct2D::*},
    },
    UI::{
        Color,
        Composition::{Desktop::DesktopWindowTarget, *},
    },
};
use windows_numerics::{Vector2, Vector3};

const GAUSSIAN_BLUR: GUID = GUID::from_u128(0x1feb6d69_2fe6_4ac9_8c58_1d7f93e7a6a5);
const COLOR_MATRIX: GUID = GUID::from_u128(0x921f03d6_641c_47df_852d_b4bb6153ae11);

enum Prop {
    Num(f32),
    Int(u32),
    Bool(bool),
    Row([f32; 20]),
}

#[implement(IGraphicsEffect, IGraphicsEffectSource, IGraphicsEffectD2D1Interop)]
struct Fx {
    id: GUID,
    props: Vec<Prop>,
    source: IGraphicsEffectSource,
}
impl IGraphicsEffect_Impl for Fx_Impl {
    fn Name(&self) -> Result<HSTRING> {
        // Names must differ inside one chain.
        Ok(HSTRING::from(if self.id == GAUSSIAN_BLUR { "blur" } else { "colour" }))
    }
    fn SetName(&self, _: &HSTRING) -> Result<()> {
        Ok(())
    }
}
impl IGraphicsEffectSource_Impl for Fx_Impl {}
impl IGraphicsEffectD2D1Interop_Impl for Fx_Impl {
    fn GetEffectId(&self) -> Result<GUID> {
        Ok(self.id)
    }
    fn GetNamedPropertyMapping(&self, _: &PCWSTR, _: *mut u32, _: *mut GRAPHICS_EFFECT_PROPERTY_MAPPING) -> Result<()> {
        Err(E_INVALIDARG.into())
    }
    fn GetPropertyCount(&self) -> Result<u32> {
        Ok(self.props.len() as u32)
    }
    fn GetProperty(&self, index: u32) -> Result<IPropertyValue> {
        match self.props.get(index as usize).ok_or(E_BOUNDS)? {
            Prop::Num(v) => PropertyValue::CreateSingle(*v)?,
            Prop::Int(v) => PropertyValue::CreateUInt32(*v)?,
            Prop::Bool(v) => PropertyValue::CreateBoolean(*v)?,
            Prop::Row(v) => PropertyValue::CreateSingleArray(v)?,
        }
        .cast()
    }
    fn GetSource(&self, _: u32) -> Result<IGraphicsEffectSource> {
        Ok(self.source.clone())
    }
    fn GetSourceCount(&self) -> Result<u32> {
        Ok(1)
    }
}

/// An outline drawn by hand, for a clip the compositor has no ready form for.
#[implement(IGeometrySource2D, IGeometrySource2DInterop)]
struct Drawn(ID2D1Geometry);
impl IGeometrySource2D_Impl for Drawn_Impl {}
impl IGeometrySource2DInterop_Impl for Drawn_Impl {
    fn GetGeometry(&self) -> Result<ID2D1Geometry> { Ok(self.0.clone()) }
    fn TryGetGeometryUsingFactory(&self, _: Ref<ID2D1Factory>) -> Result<ID2D1Geometry> { Err(E_NOTIMPL.into()) }
}

/// The open tab and the strip that joins it to its page, in window pixels.
pub struct Tongue { pub x0: f32, pub x: f32, pub top: f32, pub bottom: f32, pub y0: f32, pub y1: f32, pub r: f32, pub rt: f32, pub rb: f32, pub ft: f32, pub fb: f32, pub q: f32 }

/// Richer colour, then dimmer or paler, so text on the glass stays readable whatever lies behind it.
fn glass_matrix(sat: f32, keep: f32, lift: f32) -> [f32; 20] {
    let mut m = [0.0; 20];
    for (i, l) in [0.213, 0.715, 0.072].into_iter().enumerate() {
        for o in 0..3 {
            m[i * 4 + o] = keep * (l * (1.0 - sat) + if i == o { sat } else { 0.0 });
        }
    }
    m[15] = 1.0;
    m[16..19].fill(lift);
    m
}

pub struct Rect {
    pub x: f32,
    pub y: f32,
    pub w: f32,
    pub h: f32,
    pub r: f32,
}

struct Frost {
    vis: SpriteVisual,
    geo: CompositionRoundedRectangleGeometry,
}

pub struct Comp {
    pub c: Compositor,
    _target: DesktopWindowTarget,
    pub pages: ContainerVisual,
    pub ui: ContainerVisual,
    mirror: SpriteVisual,
    edge: CompositionVisualSurface,
    d2d: ID2D1Factory,
    frost_layer: ContainerVisual,
    frost: RefCell<HashMap<String, Frost>>,
    /// Glass for light, dark and OLED looks.
    blur: [CompositionEffectFactory; 3],
    pub look: Cell<usize>,
    /// Small machines get plain panels: a live blur costs them every frame.
    pub lite: Cell<bool>,
    ease: CompositionEasingFunction,
    stops: Vec<CompositionColorGradientStop>,
}

fn fill(v: &impl Interface) -> Result<()> {
    v.cast::<Visual>()?.SetRelativeSizeAdjustment(Vector2 { X: 1.0, Y: 1.0 })
}

impl Comp {
    pub fn new(hwnd: HWND) -> Result<Self> {
        let c = Compositor::new()?;
        let target = unsafe { c.cast::<ICompositorDesktopInterop>()?.CreateDesktopWindowTarget(hwnd, false)? };
        let root = c.CreateContainerVisual()?;
        fill(&root)?;
        target.SetRoot(&root)?;

        // White tint over the DWM acrylic: milky on top, a breath of sky at the bottom.
        let tint = c.CreateLinearGradientBrush()?;
        tint.SetStartPoint(Vector2 { X: 0.0, Y: 0.0 })?;
        tint.SetEndPoint(Vector2 { X: 0.35, Y: 1.0 })?;
        let mut stops = vec![];
        for (at, a, r, g, b) in [(0.0, 214, 250, 252, 255), (0.55, 196, 232, 241, 254), (1.0, 206, 206, 224, 252)] {
            let stop = c.CreateColorGradientStopWithOffsetAndColor(at, Color { A: a, R: r, G: g, B: b })?;
            tint.ColorStops()?.Append(&stop)?;
            stops.push(stop);
        }
        let bg = c.CreateSpriteVisual()?;
        fill(&bg)?;
        bg.SetBrush(&tint)?;

        let pages = c.CreateContainerVisual()?;
        let frost_layer = c.CreateContainerVisual()?;
        let ui = c.CreateContainerVisual()?;
        for v in [&pages, &frost_layer, &ui] {
            fill(v)?;
        }
        // Below the pages: the first column of the open page, drawn out sideways into its tab. The compositor reads it
        // in the same frame it draws the page, so tab and page can never differ.
        let (mirror, edge) = (c.CreateSpriteVisual()?, c.CreateVisualSurface()?);
        let brush = c.CreateSurfaceBrushWithSurface(&edge)?;
        brush.SetStretch(CompositionStretch::Fill)?;
        brush.SetBitmapInterpolationMode(CompositionBitmapInterpolationMode::NearestNeighbor)?;
        mirror.SetBrush(&brush)?;
        mirror.SetIsVisible(false)?;
        let d2d = unsafe { D2D1CreateFactory::<ID2D1Factory>(D2D1_FACTORY_TYPE_SINGLE_THREADED, None)? };
        let kids = root.Children()?;
        kids.InsertAtTop(&bg)?;
        kids.InsertAtTop(&mirror)?;
        kids.InsertAtTop(&pages)?;
        kids.InsertAtTop(&frost_layer)?;
        kids.InsertAtTop(&ui)?;

        let source: IGraphicsEffectSource = CompositionEffectSourceParameter::Create(h!("src"))?.cast()?;
        let glass = |sat, keep, lift| {
            // Standard deviation, balanced speed, hard border.
            let blur: IGraphicsEffectSource = Fx { id: GAUSSIAN_BLUR, props: vec![Prop::Num(30.0), Prop::Int(1), Prop::Int(1)], source: source.clone() }.into();
            let colour: IGraphicsEffect = Fx { id: COLOR_MATRIX, props: vec![Prop::Row(glass_matrix(sat, keep, lift)), Prop::Int(1), Prop::Bool(true)], source: blur }.into();
            c.CreateEffectFactory(&colour)
        };
        let blur = [glass(1.8, 0.74, 0.26)?, glass(1.7, 0.55, 0.0)?, glass(1.6, 0.36, 0.0)?];
        let ease = c.CreateCubicBezierEasingFunction(Vector2 { X: 0.2, Y: 0.85 }, Vector2 { X: 0.2, Y: 1.0 })?.cast()?;
        Ok(Self { c, _target: target, pages, ui, mirror, edge, d2d, frost_layer, frost: Default::default(), blur, look: Cell::new(0), lite: Cell::new(false), ease, stops })
    }

    /// Lets the open tab continue the edge of the page beside it, or hides that again.
    pub fn mirror(&self, of: Option<(&ContainerVisual, Tongue)>) -> Result<()> {
        let Some((page, t)) = of else { return self.mirror.SetIsVisible(false) };
        let (wide, high) = (t.x + t.r + 2.0 - t.x0, t.bottom - t.top);
        self.edge.SetSourceVisual(page)?;
        self.edge.SetSourceSize(Vector2 { X: 1.0, Y: high })?;
        let at = |x: f32, y: f32| Vector2 { X: x - t.x0, Y: y - t.top };
        let shape: ID2D1Geometry = unsafe {
            let path = self.d2d.CreatePathGeometry()?;
            let pen = path.Open()?;
            let arc = |x, y, r: f32, way| if r < 0.1 { pen.AddLine(at(x, y)) } else {
                pen.AddArc(&D2D1_ARC_SEGMENT { point: at(x, y), size: D2D_SIZE_F { width: r, height: r }, rotationAngle: 0.0, sweepDirection: way, arcSize: D2D1_ARC_SIZE_SMALL })
            };
            let (out, dip) = (D2D1_SWEEP_DIRECTION_CLOCKWISE, D2D1_SWEEP_DIRECTION_COUNTER_CLOCKWISE);
            pen.BeginFigure(at(t.x + t.r + 2.0, t.bottom), D2D1_FIGURE_BEGIN_FILLED);
            pen.AddLine(at(t.x + t.rb, t.bottom));
            arc(t.x, t.bottom - t.rb, t.rb, out);
            pen.AddLine(at(t.x, t.y1 + t.fb));
            arc(t.x - t.fb, t.y1, t.fb, dip);
            pen.AddLine(at(t.x0 + t.q, t.y1));
            arc(t.x0, t.y1 - t.q, t.q, out);
            pen.AddLine(at(t.x0, t.y0 + t.q));
            arc(t.x0 + t.q, t.y0, t.q, out);
            pen.AddLine(at(t.x - t.ft, t.y0));
            arc(t.x, t.y0 - t.ft, t.ft, dip);
            pen.AddLine(at(t.x, t.top + t.rt));
            arc(t.x + t.rt, t.top, t.rt, out);
            pen.AddLine(at(t.x + t.r + 2.0, t.top));
            pen.EndFigure(D2D1_FIGURE_END_CLOSED);
            pen.Close()?;
            path.cast()?
        };
        let source: IGeometrySource2D = Drawn(shape).into();
        self.mirror.SetClip(&self.c.CreateGeometricClipWithGeometry(&self.c.CreatePathGeometryWithPath(&CompositionPath::Create(&source)?)?)?)?;
        self.mirror.SetOffset(Vector3 { X: t.x0, Y: t.top, Z: 0.0 })?;
        self.mirror.SetSize(Vector2 { X: wide, Y: high })?;
        self.mirror.SetIsVisible(true)
    }

    /// Washes the glass behind everything into three new colours, top to bottom.
    pub fn tint(&self, colors: &[[u8; 4]]) -> Result<()> {
        for (stop, [a, r, g, b]) in self.stops.iter().zip(colors) {
            let k = self.c.CreateColorKeyFrameAnimation()?;
            k.SetDuration(TimeSpan { Duration: 700 * 10_000 })?;
            k.InsertKeyFrameWithEasingFunction(1.0, Color { A: *a, R: *r, G: *g, B: *b }, &self.ease)?;
            stop.StartAnimation(h!("Color"), &k)?;
        }
        Ok(())
    }

    /// A page's visual and the outline that rounds its corners; the outline follows the page's size by itself.
    pub fn page_visual(&self) -> Result<(ContainerVisual, ContainerVisual, CompositionRoundedRectangleGeometry)> {
        let holder = self.c.CreateContainerVisual()?;
        let shape = self.c.CreateRoundedRectangleGeometry()?;
        let follow = self.c.CreateExpressionAnimationWithExpression(h!("v.Size"))?;
        follow.SetReferenceParameter(h!("v"), &holder)?;
        shape.StartAnimation(h!("Size"), &follow)?;
        holder.SetClip(&self.c.CreateGeometricClipWithGeometry(&shape)?)?;
        holder.SetIsVisible(false)?;
        let inner = self.c.CreateContainerVisual()?;
        fill(&inner)?;
        holder.Children()?.InsertAtTop(&inner)?;
        self.pages.Children()?.InsertAtTop(&holder)?;
        Ok((holder, inner, shape))
    }

    pub fn fade(&self, v: &impl Interface, from: Option<f32>, to: f32, ms: i64) -> Result<()> {
        let a = self.c.CreateScalarKeyFrameAnimation()?;
        a.SetDuration(TimeSpan { Duration: ms * 10_000 })?;
        if let Some(f) = from {
            a.InsertKeyFrame(0.0, f)?;
        }
        a.InsertKeyFrameWithEasingFunction(1.0, to, &self.ease)?;
        v.cast::<CompositionObject>()?.StartAnimation(h!("Opacity"), &a)
    }

    pub fn slide(&self, v: &impl Interface, from: Option<Vector3>, to: Vector3, ms: i64) -> Result<()> {
        let a = self.c.CreateVector3KeyFrameAnimation()?;
        a.SetDuration(TimeSpan { Duration: ms * 10_000 })?;
        if let Some(f) = from {
            a.InsertKeyFrame(0.0, f)?;
        }
        a.InsertKeyFrameWithEasingFunction(1.0, to, &self.ease)?;
        v.cast::<CompositionObject>()?.StartAnimation(h!("Offset"), &a)
    }

    pub fn grow(&self, v: &impl Interface, to: Vector2, ms: i64) -> Result<()> {
        let a = self.c.CreateVector2KeyFrameAnimation()?;
        a.SetDuration(TimeSpan { Duration: ms * 10_000 })?;
        a.InsertKeyFrameWithEasingFunction(1.0, to, &self.ease)?;
        v.cast::<CompositionObject>()?.StartAnimation(h!("Size"), &a)
    }

    /// Live blur of the page behind every floating glass panel the UI reports.
    pub fn set_glass(&self, panels: Vec<(String, Rect)>) -> Result<()> {
        let panels = if self.lite.get() { vec![] } else { panels };
        let mut map = self.frost.borrow_mut();
        let gone: Vec<String> = map.keys().filter(|k| !panels.iter().any(|p| &p.0 == *k)).cloned().collect();
        for k in gone {
            if let Some(f) = map.remove(&k) {
                self.frost_layer.Children()?.Remove(&f.vis)?;
            }
        }
        for (key, r) in panels {
            if !map.contains_key(&key) {
                let brush = self.blur[self.look.get()].CreateBrush()?;
                brush.SetSourceParameter(h!("src"), &self.c.CreateBackdropBrush()?)?;
                let vis = self.c.CreateSpriteVisual()?;
                vis.SetBrush(&brush)?;
                let geo = self.c.CreateRoundedRectangleGeometry()?;
                vis.SetClip(&self.c.CreateGeometricClipWithGeometry(&geo)?)?;
                self.frost_layer.Children()?.InsertAtTop(&vis)?;
                self.fade(&vis, Some(0.0), 1.0, 180)?;
                map.insert(key.clone(), Frost { vis, geo });
            }
            let f = &map[&key];
            let size = Vector2 { X: r.w, Y: r.h };
            f.vis.SetOffset(Vector3 { X: r.x, Y: r.y, Z: 0.0 })?;
            f.vis.SetSize(size)?;
            f.geo.SetSize(size)?;
            f.geo.SetCornerRadius(Vector2 { X: r.r, Y: r.r })?;
        }
        Ok(())
    }
}

#[test]
fn glass_keeps_greys_grey() {
    let m = glass_matrix(1.8, 0.5, 0.1);
    for o in 0..3 {
        let v: f32 = (0..3).map(|i| m[i * 4 + o] * 0.6).sum::<f32>() + m[16 + o];
        assert!((v - 0.4).abs() < 1e-5);
    }
}
