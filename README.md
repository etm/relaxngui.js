# RelaxNGui

Annotate RelaxNG schemas and use them as UI templates to generate/edit XML files in HTML forms.

Sorry: requires jquery. Feel free to remove this dependency and send a pull request.

Also requires [uidashjs](https://www.npmjs.com/package/uidashjs): uidash_util.js
provides $XR and $.fn.serializeXML, uidash.css provides the icons and the
Adwaita Sans font. So load jquery, then uidash_util.js, then relaxngui.js (plus
uidash.css and relaxngui.css). Info boxes (e.g. a failed download of a file
field) are uidash bubbles, so with file fields also load uidash_dialogue.js/.css.

```bash
npm install relaxnguijs
```

![The form generated from the example schema](doc/example.png)

The form above is generated from the schema in the [example](#example), filled
with an existing document.

## Usage

```html
<script src="node_modules/jquery/dist/jquery.min.js"></script>
<script src="node_modules/uidashjs/uidash_util.js"></script>
<script src="node_modules/relaxnguijs/relaxngui.js"></script>
<link rel="stylesheet" href="node_modules/uidashjs/uidash.css"/>
<link rel="stylesheet" href="node_modules/relaxnguijs/relaxngui.css"/>

<div id="form"></div>
<button id="save">Save</button>

<script>
  $(document).ready(async function(){
    const rng  = await $.ajax({ url: 'order.rng', dataType: 'xml' });
    const data = await $.ajax({ url: 'order.xml', dataType: 'xml' });

    const gui = new RelaxNGui(rng, $('#form'));  // render the form
    gui.content(data);                           // optional: fill it with an existing document

    $('#form').on('relaxngui_change', () => console.log('changed:', gui.has_changed()));
    $('#save').on('click', () => console.log(gui.save_text()));
  });
</script>
```

## Recipes

A RelaxNGui schema is a normal RelaxNG schema (XML syntax) with additional
attributes and elements in the namespace `http://rngui.org` (usually prefixed
`rngui`). The snippets below go inside the root `<element>` of a schema like
the one in the [example](#example); all annotations are listed in the
[schema reference](#schema-reference).

### Lists

A `<zeroOrMore>` creates an add button (`rngui:label`); entries can be
deleted (uidash `delete` icon) and moved by drag and drop (uidash `reposition`
icon). The entries are inside a `div.relaxngui_entries` right before the add
button, e.g. to let only the entries scroll (`max-height`, `overflow-y: auto`).
Wrap it in an element with a
`rngui:header` to get a section:

```xml
<element name="items" rngui:header="Items">
  <zeroOrMore rngui:label="Add Item">
    <element name="item" rngui:label="Article">
      <data type="string" rngui:label="Article number"/>
    </element>
  </zeroOrMore>
</element>
```

### Free name/value pairs

An element with `<anyName/>` instead of a name lets the user type the element
name. `rngui:unique` prevents duplicate names, `rngui:labeltype="xml"` allows
full XML names:

```xml
<zeroOrMore rngui:label="Add Property">
  <element rngui:label="Name">
    <anyName rngui:unique="true"/>
    <data type="string" rngui:label="Value"/>
  </element>
</zeroOrMore>
```

`rngui:pattern` on `<anyName>` replaces the built-in name pattern with your
own. Input that does not match is rejected while typing, so the pattern has to
accept every prefix of a valid name (e.g. `^R\d*$`, not `^R\d+$`):

```xml
<anyName rngui:unique="true" rngui:pattern="^R\d*$"/>
```

`rngui:default` on `<anyName>` fills in the name of every newly added entry
(loaded content keeps its names). A `javascript:` prefix evaluates the rest,
e.g. to generate the next free id; `rngui:readonly="true"` prevents editing it:

```xml
<anyName rngui:unique="true" rngui:default="javascript:next_id()" rngui:readonly="true"/>
```

### Optional fields

Fields inside `<optional>` get a greyed out label until they have a value;
empty ones are not saved:

```xml
<optional>
  <element name="note" rngui:label="Note">
    <text rngui:label="Anything else?"/>
  </element>
</optional>
```

An `<optional>` with several fields is all or nothing: it is only saved when
all its fields are filled out, otherwise none of them is saved. This includes
the fields of groups and sub-elements inside it, at any depth; a nested
`<optional>` is checked on its own. Until it is complete:

* every `rngui:header` inside it (of a `<group>` or of an element with
  sub-elements) is crossed out: with a solid line while all fields are empty,
  with a dotted line as soon as some are filled out,
* the labels of the fields that are already filled out are crossed out with a
  dotted line.

The lines have the color `--relaxngui-incomplete`.

```xml
<optional>
  <element name="emergency" rngui:header="Emergency Contact">
    <element name="contact" rngui:label="Contact">
      <data type="string"/>
    </element>
    <element name="contactphone" rngui:label="Phone">
      <data type="string"/>
    </element>
  </element>
</optional>
```

Lists (`<zeroOrMore>`) inside an `<optional>` are not part of this check.

### Groups

A `<group>` bundles fields without creating an element in the XML. With
`rngui:header` (and `rngui:fold`) it becomes a section of its own; groups can be
nested and can be used inside elements, lists and `<optional>`:

```xml
<group rngui:header="Address" rngui:fold="closed">
  <element name="street" rngui:label="Street">
    <data type="string"/>
  </element>
  <element name="city" rngui:label="City">
    <data type="string"/>
  </element>
</group>
```

saves `<street>` and `<city>` directly inside the surrounding element (see
`tests/rngtest15.html`).

### Foldable sections

`rngui:fold` makes a section with `rngui:header` collapsible. With
`closed_conditional` it starts closed, unless one of its fields has a value:

```xml
<element name="timing" rngui:header="Timing" rngui:fold="closed_conditional">
  <element name="deadline" rngui:label="Deadline">
    <data type="date" rngui:label="YYYY-MM-DD"/>
  </element>
</element>
```

### Choosing between alternatives

A `<choice>` of `<element>`s and/or `<zeroOrMore>`s adds a select box (saved
as element `rngui:name`), shows only the selected alternative and saves only
that one. The alternatives are independent, they may even use the same
element names:

```xml
<choice rngui:name="purpose" rngui:label="Purpose">
  <element name="url" rngui:label="Model"
           rngui:choice_label="Process Execution" rngui:choice_value="execution">
    <data type="string" rngui:label="Link to testset"/>
  </element>
  <zeroOrMore rngui:label="Add Model" rngui:header="Models"
              rngui:choice_label="Resource Selection" rngui:choice_value="selection">
    <element name="url" rngui:label="Model">
      <data type="string" rngui:label="Link to testset"/>
    </element>
  </zeroOrMore>
</choice>
```

Selecting *Resource Selection* and adding two models saves:

```xml
<purpose rngui-nonfunctional="true">selection</purpose>
<url>https://example.org/a.xml</url>
<url>https://example.org/b.xml</url>
```

Consumers can ignore the `rngui-nonfunctional` selector; `content()` needs it
to restore the selection. See `tests/rngtest12.rng`, which also has a choice
inside a list.

### Showing and hiding fields

A UI only switch (`rngui-nonfunctional`) whose `rngui:onchange` shows other
elements, which start hidden (`rngui:visible="false"`), for one value and hides
them for all others. `rngui:oninit` restores the visibility when existing
content is loaded:

```xml
<element name="handling" rngui:label="Handling"
         rngui:onchange="self.relaxngui_switch_visibility(current_element,'collect','> order > collect')"
         rngui:oninit="self.relaxngui_visible('collect','> order > collect')">
  <attribute name="rngui-nonfunctional"/>
  <choice>
    <value rngui:label="By Single Worker">single</value>
    <value rngui:label="By Multiple Workers">collect</value>
  </choice>
</element>
<optional>
  <element name="collect" rngui:label="Minimum Workers" rngui:visible="false">
    <data type="nonNegativeInteger" rngui:label="0 means all"/>
  </element>
</optional>
```

Attributes work the same way: an attribute path ends in `[name]`, and an
element without name (`<anyName/>` or none) is `*`. Inside a list entry the
helpers first look in the entry of the changed field, so every entry switches
its own fields. An attribute inside `<optional>` is shown, and saved only when
filled out (see `tests/rngtest16.rng`):

```xml
<zeroOrMore rngui:label="New Parameter">
  <element rngui:label="Name">
    <anyName/>
    <attribute name="type" rngui:label="Type"
               rngui:onchange="self.relaxngui_switch_visibility(current_element,'C','> arguments > parameters > *[mimetype]')"
               rngui:oninit="self.relaxngui_visible('C','> arguments > parameters > *[mimetype]')">
      <choice>
        <value>S</value>
        <value>C</value>
      </choice>
    </attribute>
    <optional>
      <attribute name="mimetype" rngui:label="Mimetype" rngui:visible="false" rngui:default="application/json">
        <data type="string"/>
      </attribute>
    </optional>
    <data type="string" rngui:label="Value"/>
  </element>
</zeroOrMore>
```

For anything more involved than a single toggle, prefer
[choosing between alternatives](#choosing-between-alternatives).

### Compact entries

`rngui:displaytype="compact"` on an element without element children puts its
attributes as buttons into the row of its name/value, instead of one row each:
after the arrow for a named element, before the name input for one without name.
A choice opens a menu (uidash_custommenu.js/.css), anything else a bubble with
an input (uidash_dialogue.js/.css), so load these too. A choice button shows
the current value, any other button its label; the title of a button shows the
current value (for a choice its `rngui:label`, as in the menu). Hidden
attributes hide their button; save, `content()`,
`rngui:onchange` and the visibility helpers work as without `compact`. Elements
with element children ignore it. Add it to the element in the example above:

```xml
<element rngui:label="Name" rngui:displaytype="compact">
```

### Select boxes from a URL

`rngui:href` loads the options, `rngui:extract` turns the response (`data`)
into `[[label, value], ...]`:

```xml
<element name="user" rngui:label="User">
  <choice rngui:href="/users.json"
          rngui:extract="data.map((u) => [u.name, u.id])"/>
</element>
```

### Color picker

```xml
<element name="color" rngui:label="Color">
  <choice rngui:type="color">
    <value>#99c1f1</value>
    <value>#8ff0a4</value>
    <value>#f66151</value>
  </choice>
</element>
```

### File upload

`rngui:filehandler` adds an upload button. Its code gets the `File` as `file`
and must synchronously return the URL that becomes the value (the field
expects an `https://` URL and is marked invalid otherwise):

```xml
<element name="document" rngui:label="Document">
  <data type="string" rngui:label="URL" rngui:filehandler="upload(file)"/>
</element>
```

## Example

`order.rng`:

```xml
<element name="order" rngui:version="1.2" rngui:header="Order"
         datatypeLibrary="http://www.w3.org/2001/XMLSchema-datatypes"
         xmlns="http://relaxng.org/ns/structure/1.0" xmlns:rngui="http://rngui.org">
  <attribute name="id" rngui:label="Order ID">
    <data type="string" rngui:label="e.g. A-42"/>
  </attribute>
  <element name="customer" rngui:label="Customer">
    <data type="string" rngui:label="Full name"/>
  </element>
  <element name="priority" rngui:label="Priority" rngui:hint="High priority orders are shipped first.">
    <choice>
      <value rngui:label="Normal">normal</value>
      <value rngui:label="High">high</value>
    </choice>
  </element>
  <element name="quantity" rngui:label="Quantity">
    <data type="positiveInteger" rngui:label="Number of items">
      <param name="maxInclusive">100</param>
    </data>
  </element>
  <optional>
    <element name="note" rngui:label="Note">
      <text rngui:label="Anything else?" rngui:wrap="true"/>
    </element>
  </optional>
  <element name="items" rngui:header="Items" rngui:fold="open">
    <zeroOrMore rngui:label="Add Item">
      <element name="item" rngui:label="Article">
        <data type="string" rngui:label="Article number"/>
      </element>
    </zeroOrMore>
  </element>
  <element name="extras" rngui:header="Extras" rngui:fold="closed">
    <zeroOrMore rngui:label="Add Extra">
      <element rngui:label="Name">
        <anyName rngui:unique="true"/>
        <data type="string" rngui:label="Value"/>
      </element>
    </zeroOrMore>
  </element>
</element>
```

This renders a form with the fields *Order ID*, *Customer*, *Priority* (a select
box with a hint), *Quantity* (1-100) and an optional *Note*, followed by a
foldable *Items* section with an *Add Item* button and a closed *Extras*
section where arbitrary name/value pairs can be added. `save_text()` then
returns something like:

```xml
<order id="A-42">
  <customer>Jane Doe</customer>
  <priority>high</priority>
  <quantity>3</quantity>
  <items>
    <item>4711</item>
    <item>0815</item>
  </items>
  <extras>
    <giftwrap>yes</giftwrap>
  </extras>
</order>
```

and `save_json()`:

```json
{
  "@id": "A-42",
  "customer": "Jane Doe",
  "priority": "high",
  "quantity": "3",
  "items": { "item": [ "4711", "0815" ] },
  "extras": { "giftwrap": "yes" }
}
```

`content_json()` reads this format back (see `tests/rngtest14.html`).

More examples can be found in the `tests` directory (open the `.html` files
through a web server).

## API

### Constructor

```js
new RelaxNGui(rng, target, ceval, ignore = false, upload = true)
```

| Parameter | Meaning |
|-----------|---------|
| `rng`     | The annotated RelaxNG schema, as `XMLDocument` or as XML string. |
| `target`  | jQuery object the form is rendered into. |
| `ceval`   | Optional function used instead of `eval` for `javascript:` values in `rngui:default` and `rngui:href` (e.g. to evaluate them in your own scope). |
| `ignore`  | If `true`, all schema elements carrying `rngui:ignore` are skipped. |
| `upload`  | If `false`, no upload button is shown for fields with `rngui:filehandler`. |

### Methods

| Method | Returns |
|--------|---------|
| `content(xml)` | Fills the form from an XML document (`XMLDocument` or string). Repeated elements are created as needed, then `rngui:oninit` handlers run and a checkpoint is set. |
| `content_object(obj)` | Fills the form from a JavaScript object in the format of `save_object()`. The root name and the namespaces come from the schema. Keys that are no XML names are skipped with a console warning. |
| `content_json(text)` | `content_object()` from a JSON string. |
| `save()` | The form content as `XMLDocument`. Invisible parts (`rngui:visible="false"`, or hidden by a choice), empty optional elements and `<optional>`s that are not completely filled out are left out. |
| `save_text()` | The same, as pretty printed XML string. |
| `save_object()` | The form content as JavaScript object: attributes become `@name` keys, mixed text becomes `#text`, repeated elements become arrays (always arrays when the schema says they may repeat). |
| `save_json()` | `save_object()` as JSON string. |
| `set_checkpoint()` / `has_changed()` | Remember the current state / check if the user changed something since then. |

Helpers meant to be called from `rngui:onchange` / `rngui:oninit` code (where the
instance is available as `self`). Paths are written like `'> order > items'`
(element names from the root, separated by `>`; `*` for an element without
name, a trailing `[name]` for an attribute, e.g. `'> order > *[mimetype]'`).
Inside a list entry the paths are first looked up in the entry of the field:

| Helper | Effect |
|--------|--------|
| `self.relaxngui_toggle(path, ...)` | Toggle visibility of the elements at the paths. |
| `self.relaxngui_show(what, val, path, ...)` / `self.relaxngui_hide(...)` | Show / hide the paths if the value of field `what` (e.g. `current_element`) equals `val`. |
| `self.relaxngui_switch_visibility(what, val, path, ...)` | Show the paths if `what` equals `val`, hide them otherwise. |
| `self.relaxngui_visible(val, path, ...)` / `self.relaxngui_hidden(...)` | Same as show / hide, for `rngui:oninit` (compares against the initialised element). |
| `self.relaxngui_value_if_loaded(val, path, ...)` | For `rngui:oninit`: set the initialised field to `val` if `content()` filled one of the paths (in a list: in the same entry). Restores a switch with `rngui:save="false"`, e.g. `type` is `C` when a `mimetype` was loaded. |

### Events

Triggered on `target`: `relaxngui_change` (a value changed, an entry was added
or removed), `relaxngui_remove` (an entry of a list was removed) and
`relaxngui_move` (an entry of a list was moved by drag and drop).

## Schema Reference

Only things with a `rngui:label` (or `rngui:header`) are shown; an element
without any annotation is still part of the generated XML, but has no visible
field.

### Supported RelaxNG constructs

| Construct | Rendered as |
|-----------|-------------|
| `<element name="...">` | A row (with `rngui:label`) and/or a section (with `rngui:header`). Nested elements are nested sections. An `ns` attribute sets the namespace of the generated element. |
| `<attribute name="...">` | A row inside its element (needs `rngui:label`). |
| `<element>` with `<anyName/>` | A key/value row: the user types the element name and its value. |
| `<data type="string">` | Text input. |
| `<data type="integer">`, `nonNegativeInteger`, `positiveInteger`, `float` | Text input restricted to numbers of that kind. |
| `<data type="date">` | Text input restricted to `YYYY-MM-DD`. |
| `<data type="boolean">` | Checkbox. |
| `<param name="minInclusive">`, `maxInclusive`, `pattern` | Restrict the input of the enclosing `<data>`. |
| `<text/>` | Multi line text field (one `<li>` per line). |
| `<choice>` of `<value>`s | Select box (or color picker, see `rngui:type`). |
| `<choice>` of `<element>`s and/or `<zeroOrMore>`s | Select box that shows only the selected alternative; only that alternative is saved (see [Choosing between alternatives](#choosing-between-alternatives)). |
| `<zeroOrMore>` | A list with an add button; entries can be deleted and reordered. |
| `<optional>` | The contained fields are marked optional; empty ones are not saved. With several fields it is all or nothing (see [Optional fields](#optional-fields)). |
| `<group>` | Its content, inline or as a section (with `rngui:header`); creates no element of its own (see [Groups](#groups)). |

Other constructs (`oneOrMore`, `interleave`, `ref`/`define`, ...) are
not rendered.

### rngui attributes

| Attribute | Allowed on | Meaning |
|-----------|-----------|---------|
| `rngui:version` | root element | Version of the annotation format (currently `1.2`), informational. |
| `rngui:label` | `element`, `attribute` | Label of the row. |
| | `data`, `text` | Placeholder (and tooltip) of the input. |
| | `element` with `anyName` | Placeholder of the name input. |
| | `zeroOrMore` | Text of the add button. |
| | `value` | Text shown in the select box (default: the value itself). |
| | `choice` of alternatives | Label of the select box. |
| `rngui:length` | `element`, `attribute` | Width of the label column in px, or in em with an `em` suffix, e.g. `8em` (default: measured from the longest label). For unnamed elements, the width of the name input; for attributes of compact elements, the minimum width of their button. |
| `rngui:labeltype` | `element` with `anyName` | `xml` allows full XML names (with `-` and uppercase) for the name input. |
| `rngui:displaytype` | `element` without element children | `compact`: its attributes become buttons in the row of name/value (see [Compact entries](#compact-entries)). |
| `rngui:header` | `element`, `group`, `zeroOrMore` in a `choice` | Section header shown above the content. |
| `rngui:fold` | anything with `rngui:header` | Make the section foldable: `open`, `closed`, or `closed_conditional` (closed unless one of its fields has a value). |
| `rngui:hint` | `element`, `attribute` | Help text shown below the row. |
| `rngui:default` | `element`, `attribute` | Default value. A value starting with `javascript:` is evaluated (see `ceval`). |
| `rngui:visible` | `element`, `attribute` | `false` hides it; hidden things are not saved. An `attribute` without `rngui:label` and with a single `<value>` (e.g. `<attribute name="type"><value>C</value></attribute>`) is not shown, but always saved with that value. |
| `rngui:save` | `attribute` in `<optional>` (or with `rngui:ignore`) | `false` shows it, but leaves it out of the saved XML/JSON (e.g. a switch whose value follows from other fields, see `relaxngui_value_if_loaded`). Elsewhere it is ignored with a warning, the saved XML would not match the schema. |
| `rngui:readonly` | `data` | `true` makes the input read only. |
| `rngui:wrap` | `text` | `true` wraps long lines. |
| `rngui:lax` | `data` with `<param name="pattern">` | `true`: input that does not match the pattern marks the field invalid instead of being rejected while typing, so the pattern need not accept every prefix (e.g. `https?://\S+`). |
| `rngui:action_button_label` | `element` | Adds a button to the row (or list entry); the label may contain markup like every label, e.g. an icon `<i class="uidash-icon-target"></i>`. Needs `rngui:action_button_handler`. The button is greyed out while the content is empty or invalid. |
| `rngui:action_button_handler` | `element` | JavaScript evaluated on click. Available: `current_element` (the button), `entry` (its row or list entry). |
| `rngui:ignore` | any | Skipped if the constructor is called with `ignore = true`. |
| `rngui:unique` | `anyName` | `true`: names must be unique within the list. |
| `rngui:type` | `choice` | `color`: render the values (CSS colors) as color picker. |
| `rngui:href`, `rngui:extract` | `choice` | Load the options from a URL (`javascript:` allowed); `rngui:extract` is evaluated with the response in `data` and must return `[[label, value], ...]`. |
| `rngui:name` | `choice` of alternatives | Name of the selector element (required). It is saved as `rngui-nonfunctional` element. |
| `rngui:choice_label` | `element`, `zeroOrMore` in a `choice` | Text of this alternative in the select box (default: the element name; for `zeroOrMore` the name of its element). |
| `rngui:choice_value` | `element`, `zeroOrMore` in a `choice` | Value saved in the selector element when this alternative is selected (default: its position, `0`, `1`, ...). |
| `rngui:onchange` | `element`, `attribute` | JavaScript evaluated when the value changes (or, on an element containing a list, when entries are added/removed). Available: `self`, `current_element`, `current_element_main` (for an attribute: its element). |
| `rngui:oninit` | `element`, `attribute` | JavaScript evaluated after `content()` filled the form, once per list entry (and for the template of new entries). |
| `rngui:ondelete` | `element` in a `zeroOrMore` | JavaScript evaluated when the user deletes the entry, before it is removed. Available: `self`, `current_element` (the element, with its fields still filled), `remove` (function that removes the entry). If the result is `false`, the entry is kept; call `remove()` later to delete it after all, e.g. from the button of a confirmation dialogue. Not evaluated when `content()` replaces the entries, nor for the entries of lists inside a deleted entry. |
| `rngui:filehandler` | `data type="string"` | Adds a file upload button. The code is evaluated with `file` (the `File`) and `content` (a `FileReader`, `content.result` holds an `ArrayBuffer`); its result (an URL) becomes the value. |

### rngui elements

| Element | Meaning |
|---------|---------|
| `<attribute name="rngui-nonfunctional"/>` | Inside an `element`: the element is only there for the UI (e.g. a switch that toggles other fields). It is saved with `rngui-nonfunctional="true"`, so consumers can ignore it. |
| `<rngui:script>...</rngui:script>` | Inside an `element`: JavaScript that is added to the form as `<script>`. |
