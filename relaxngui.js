/*
  This file is part of RELAXNGUI.JS.

  RELAXNGUI.JS is free software: you can redistribute it and/or modify it under
  the terms of the GNU Lesser General Public License as published by the Free
  Software Foundation, either version 3 of the License, or (at your option) any
  later version.

  RELAXNGUI.JS is distributed in the hope that it will be useful, but WITHOUT ANY
  WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR
  A PARTICULAR PURPOSE. See the GNU Lesser General Public License for more
  details.

  You should have received a copy of the GNU Lesser General Public License along
  with RELAXNGUI.JS (file LICENSE in the main directory). If not, see
  <http://www.gnu.org/licenses/>.
*/

var RelaxNGui = function(rng,target,ceval,ignore=false,upload=true) {
  if (!(rng instanceof XMLDocument)) { // rng has to be XMLDocument //{{{
    rng = $XR($(rng).serializeXML());
  } //}}}

  var optcount = 0;
  var optional_scope = function(ele) { //{{{
    let s = $(ele).closest('.relaxngui_dyn, .relaxngui_template');
    return s.length > 0 ? s.first() : target;
  }; //}}}
  var optional_fields = function(ele) { //{{{
    let id = $(ele).attr('data-relaxngui-optional');
    if (id === undefined) { return []; }
    return optional_scope(ele).find('[data-optional="true"][data-relaxngui-optional="' + id + '"][data-relaxngui-visible=true]').filter(function(){
      return $(this).parents('[data-relaxngui-visible=false]').length == 0;
    }).toArray();
  }; //}}}
  var optional_complete = function(ele) { //{{{
    return optional_fields(ele).every((f) => $(f).get_val() != '');
  }; //}}}
  var optional_refresh = function(scope) { //{{{
    $(scope).find('.relaxngui_table[data-relaxngui-optional]').each((_,g) => {
      let complete = optional_complete(g);
      $(g).toggleClass('relaxngui_incomplete',!complete);
      $(g).toggleClass('relaxngui_partial',!complete && optional_fields(g).some((f) => $(f).get_val() != ''));
    });
    // cross out the labels of the filled fields, with or without a header
    $(scope).find('[data-optional="true"][data-relaxngui-optional]').each((_,f) => {
      $(f).siblings('label').toggleClass('relaxngui_incomplete',$(f).get_val() != '' && !optional_complete(f));
    });
  }; //}}}
  var entry_fields = function(entry) { //{{{
    return entry.find('input[data-relaxngui-path], select[data-relaxngui-path], [contenteditable][data-relaxngui-path]').not(entry.find('.relaxngui_template *')).filter(function(){
      return $(this).attr('data-relaxngui-visible') != 'false' && $(this).parents('[data-relaxngui-visible=false]').length == 0;
    }).toArray();
  }; //}}}
  var action_button = function(tag){ //{{{
    if (!tag.hasAttributeNS('http://rngui.org','action_button_label') || !tag.hasAttributeNS('http://rngui.org','action_button_handler')) { return $(); }
    let act = $('<button type="button" data-type="act"></button>');
        act.html(tag.getAttributeNS('http://rngui.org','action_button_label')); // like all labels: may contain markup, e.g. an icon
        act.attr('data-relaxngui-action-handler',tag.getAttributeNS('http://rngui.org','action_button_handler'));
    return act;
  }; //}}}
  var checkuniqueness = function(container,target) { //{{{
    let val = $(target).get_val();
    let eles = container.find('> .relaxngui_dyn > .relaxngui_table > .relaxngui_row > .relaxngui_cell[data-relaxngui-unique="true"]');
    let seen = false;
    eles.each((_,ele) => {
      if (target != ele && $(ele).get_val() == val) {
        seen = true;
      }
    });
    if (seen) {
      target.setCustomValidity('Name already used');
      $(target).addClass('invalid');
    } else {
      target.setCustomValidity('');
      $(target).removeClass('invalid');
    }
  }; //}}}

  var rec_lenextract = function(elements,lencount=0) { //{{{
    $.each(elements,function(k,v){
      var tag = $(v)[0];
      if ((tag.localName == 'element') && (tag.namespaceURI == 'http://relaxng.org/ns/structure/1.0')) {
        $(tag).children('attribute').each(function(l,w){
          let tmp = lenextract($(w)[0],lencount);
          if (tmp > lencount) { lencount = tmp; }
        });
        let tmp = lenextract(tag,lencount);
        if (tmp > lencount) { lencount = tmp; }
      }
      if (((tag.localName == 'optional') || (tag.localName == 'group')) && (tag.namespaceURI == 'http://relaxng.org/ns/structure/1.0')) {
        let tmp = rec_lenextract(tag.children);
        if (tmp > lencount) { lencount = tmp; }
      }
      if ((tag.localName == 'choice') && (tag.namespaceURI == 'http://relaxng.org/ns/structure/1.0') && $(tag).children('element, zeroOrMore').length > 0) {
        let tmp = lenextract(tag,lencount);
        if (tmp > lencount) { lencount = tmp; }
        tmp = rec_lenextract(tag.children,lencount);
        if (tmp > lencount) { lencount = tmp; }
      }
    });
    return lencount;
  }; //}}}
  var lenextract = function(tag, lencount) { //{{{
    $.each(tag.attributes,function(k,v){
      if ((v.localName == 'label') && (v.namespaceURI == 'http://rngui.org')) {
        $('#relaxngui_ruler').text(v.nodeValue);
        lencount = $('#relaxngui_ruler')[0].getBoundingClientRect().width;
      }
      // if ((v.localName == 'label') && (v.namespaceURI == 'http://rngui.org')) { lencount = v.nodeValue.length > lencount ? v.nodeValue.length : lencount; }
      if ((v.localName == 'length') && (v.namespaceURI == 'http://rngui.org')) { lencount = length_fixed(v.nodeValue); }
    });
    return lencount;
  }; //}}}
  var length_fixed = function(val) { //{{{
    let len = parseFloat(val);
    if (val.match(/em\s*$/)) { len *= parseFloat(getComputedStyle($('#relaxngui_ruler')[0]).fontSize); }
    return len;
  }; //}}}

  var labextract = function(type,tag) { //{{{
    var ret = { 'type': type, 'wrap': false, 'readonly': false, 'label': '', default: '' };
    $.each(tag.attributes,function(k,v){
      if ((v.localName == 'label')       && (v.namespaceURI == 'http://rngui.org')) { ret['label']       = v.nodeValue; }
      if ((v.localName == 'readonly')    && (v.namespaceURI == 'http://rngui.org')) { ret['readonly']    = v.nodeValue == 'true' ? true : false; }
      if ((v.localName == 'wrap')        && (v.namespaceURI == 'http://rngui.org')) { ret['wrap']        = v.nodeValue == 'true' ? true : false; }
      if ((v.localName == 'lax')         && (v.namespaceURI == 'http://rngui.org')) { ret['lax']         = v.nodeValue == 'true' ? true : false; }
      if ((v.localName == 'filehandler') && (v.namespaceURI == 'http://rngui.org')) { ret['filehandler'] = v.nodeValue; ret['pattern'] = 'https://[^\\s$.?#].[^\\s]*'; }
    });
    $.each(tag.children,function(k,v){
      if ((v.localName == 'param') && (v.namespaceURI == 'http://relaxng.org/ns/structure/1.0')) {
        $.each(v.attributes,function(l,w){
          if ((w.localName == 'name') && (w.nodeValue == 'minInclusive')) {
            ret['min'] = v.lastChild.nodeValue;
          }
          if ((w.localName == 'name') && (w.nodeValue == 'maxInclusive')) {
            ret['max'] = v.lastChild.nodeValue;
          }
          if ((w.localName == 'name') && (w.nodeValue == 'pattern')) {
            ret['pattern'] = v.lastChild.nodeValue;
          }
        });
      }
    });
    return ret;
  }; //}}}

  var addelements = function(target,container,first) { //{{{
    var template = target.parent().find('> .relaxngui_template').clone(true,true);
    template.removeClass('relaxngui_template');

    // setting id for every row
    template.find('.relaxngui_row').not(template.find('.relaxngui_template .relaxngui_row')).each(function(){
      let row = $(this);

      let newid = Math.random().toString(36).slice(2);

      row.find('[id="_"]').attr('id', newid);
      row.find('[for="_"]').attr('for', newid);
      row.find('[name="_"]').attr('name', newid);
      row.find('[id^="_checkbox_"], [id="_file"], [id="_button"], [id="_download"]').each(function(){ this.id = newid + this.id; });
      row.find('[for^="_checkbox_"]').each(function(){ this.setAttribute('for', newid + this.getAttribute('for')); });
    });

    template.find('[data-relaxngui-template]').each(function(j,t){
      $(t).attr('data-relaxngui-template','false');
    });
    template.find('.relaxngui_template [data-relaxngui-template]').each(function(j,t){
      $(t).attr('data-relaxngui-template',true);
    });
    template.addClass('relaxngui_dyn');
    template.on('click', '> [data-type=del]', function(ev){ delelements($(ev.target)); });
    template.find('> [data-type=mov]').movelements(template);

    var entries = target.prev('.relaxngui_entries'); // the add button follows the entries of its list
    if ((entries.children('.relaxngui_dyn').length + (container.hasClass('odd') ? 1 : 0)) % 2 == 1) { // dark item (see css): swap its stripes
      var evens = template.find('.even');
      var odds = template.find('.odd');
      evens.each(function(k,v){
        $(v).removeClass('even');
        $(v).addClass('odd');
      });
      odds.each(function(k,v){
        $(v).removeClass('odd');
        $(v).addClass('even');
      });
    }

    entries.append(template);
    optional_refresh(template);
    if (first == false) { // only for new entries, loaded content sets its own names
      template.find('input[data-relaxngui-name-default]').not(template.find('.relaxngui_template input')).each(function(){
        let defaul = $(this).attr('data-relaxngui-name-default');
        if (defaul.match(/^javascript:/)) {
          defaul = defaul.replace(/^javascript:/,'');
          defaul = ceval ? ceval(defaul) : eval(defaul);
        }
        $(this).val(defaul);
      });
      if (container.is("[data-relaxngui-onchange]")) {
        eval(container.attr('data-relaxngui-onchange'));
        container.trigger('relaxngui_change');
      } else if (entry_fields(template).every((f) => $(f).get_val() != '')) {
        container.trigger('relaxngui_change');
      }
    }
  }; //}}}
  var delelements = function(target) { //{{{
    var it = target.parent();
    var par = it.parent().parent(); // entry > entries > the element of the list
    let current_element = it.children('[data-relaxngui-ondelete]');
    let remove = () => {
      if (par.is("[data-relaxngui-onchange]")) {
        eval(par.attr('data-relaxngui-onchange'));
        par.trigger('relaxngui_change');
        it.remove();
      } else {
        let empty = entry_fields(it).every((f) => $(f).get_val() == '');
        it.remove();
        if (!empty) { par.trigger('relaxngui_change'); }
      }
      par.trigger('relaxngui_remove');
    };
    if (current_element.length > 0) {
      if (eval(current_element.attr('data-relaxngui-ondelete')) === false) { return; }
    }
    remove();
  }; //}}}

  var recshow_header = function(tag,ret,level){ //{{{
    var header;
    var fold;
    $.each(tag.attributes,function(k,v){
      if ((v.localName == 'header') && (v.namespaceURI == 'http://rngui.org')) { header = v.nodeValue; }
      if ((v.localName == 'fold') && (v.namespaceURI == 'http://rngui.org')) { fold = v.nodeValue; }
    });
    if (header) {
      if (fold != undefined) {
        var xxx = $("<div data-relaxngui-level='" + level + "' class='relaxngui_header fold'>" + header + "</div>");
            xxx.prepend($("<span class='relaxngui_fold'></span>"));
        ret.append(xxx);
        if (fold == 'closed' || fold == 'closed_conditional') {
          ret.addClass('closed');
        }
        if (fold == 'closed_conditional') {
          ret.addClass(fold);
        }
      } else {
        ret.append($("<div data-relaxngui-level='" + level + "' class='relaxngui_header'>" + header + "</div>"));
      }
    }
    return fold;
  } //}}}
  var recshow_data = function(node,defaul,tpath,datalist,second,template,path,optional,id) { //{{{
    if (defaul && typeof defaul == 'string' && defaul.match(/^javascript:/)) {
      defaul = defaul.replace(/^javascript:/,'');
      defaul = ceval ? ceval(defaul) : eval(defaul);
    }
    var os = (optional ? " onkeyup='var sl = $(this).siblings(\"label\"); if ($(this).get_val() == \"\") { if (!sl.hasClass(\"optional\")) { sl.addClass(\"optional\") } } else { sl.removeClass(\"optional\") }' data-optional='true' data-relaxngui-optional='" + optional + "'" : " data-optional='false'");
    if (second.readonly)
      node.append($("<input      data-relaxngui-visible='true'                                                                  " + (defaul && typeof defaul == 'string' ? 'value="' + defaul + '"' : '') + " data-relaxngui-template='" + template + "' data-relaxngui-parent='" + path + "' data-relaxngui-path='" + tpath + "' class='relaxngui_cell' type='text'                                                                              title='" + (second.label != '' ? second.label : '') + "'                            id='" + id + "' readonly='readonly'" + os + "></input>"));
    else {
      if (second.type == 'string') {
        if (second.filehandler) {
          node.append($("<input type='file' style='display:none' id='" + id + "file'></input>"));
          if (upload) {
            node.append($("<button class='file' title='" + (second.label != '' ? second.label : '') + "' id='" + id + "button'><i style='font-size: 1.8em;' class='uidash-icon-folder-open'></i></button>"));
          }
          node.append($("<button class='download' title='download' id='" + id + "download'><i style='font-size: 1.8em;' class='uidash-icon-download'></i></button>"));
          node.append($("<input  data-relaxngui-visible='true'                                                                  " + (defaul && typeof defaul == 'string' ? 'value="' + defaul + '"' : '') + " data-relaxngui-template='" + template + "' data-relaxngui-parent='" + path + "' data-relaxngui-path='" + tpath + "' class='relaxngui_cell' type='text'                                                                              title='" + (second.label != '' ? second.label : '') + "'                            id='" + id + "' placeholder='" + second.label + "'" + (second.pattern != undefined ? (" pattern='" + second.pattern + "'") : '') + " data-relaxngui-lax-pattern='true' required " + os + "></input>"));
        } else {
          node.append($("<input  data-relaxngui-visible='true'                                                                  " + (defaul && typeof defaul == 'string' ? 'value="' + defaul + '"' : '') + " data-relaxngui-template='" + template + "' data-relaxngui-parent='" + path + "' data-relaxngui-path='" + tpath + "' class='relaxngui_cell' type='text'                                                                              title='" + (second.label != '' ? second.label : '') + "'                            id='" + id + "' placeholder='" + second.label + "'" + (second.pattern != undefined ? (" pattern='" + second.pattern + "'") : '') + (second.lax ? " data-relaxngui-lax-pattern='true'" : '') + os + "></input>"));
        }
      } else if (second.type == 'integer') {
        node.append($("<input    data-relaxngui-visible='true'                                                                  " + (defaul && typeof defaul == 'string' ? 'value="' + defaul + '"' : '') + " data-relaxngui-template='" + template + "' data-relaxngui-parent='" + path + "' data-relaxngui-path='" + tpath + "' class='relaxngui_cell' type='text'     pattern='([\\+\\-]?[0-9]+)|(^!.*)'                                       title='" + (second.label != '' ? second.label : 'integer number') + "'              id='" + id + "' placeholder='" + second.label + "'" + (second.min != undefined ? (" min='" + second.min + "'") : '') + (second.max != undefined ? (" max='" + second.max + "'") : '') + os + "></input>"));
      } else if (second.type == 'positiveInteger') {
        if (second.min == undefined) second.min = 1;
        node.append($("<input    data-relaxngui-visible='true'                                                                  " + (defaul && typeof defaul == 'string' ? 'value="' + defaul + '"' : '') + " data-relaxngui-template='" + template + "' data-relaxngui-parent='" + path + "' data-relaxngui-path='" + tpath + "' class='relaxngui_cell' type='text'     pattern='([\\+]?[1-9]+[0-9]*)|(^!.*)'                                    title='" + (second.label != '' ? second.label : 'positive integer number') + "'     id='" + id + "' placeholder='" + second.label + "'" + (second.min != undefined ? (" min='" + second.min + "'") : '') + (second.max != undefined ? (" max='" + second.max + "'") : '') + os + "></input>"));
      } else if (second.type == 'nonNegativeInteger') {
        if (second.min == undefined) second.min = 0;
        node.append($("<input    data-relaxngui-visible='true'                                                                  " + (defaul && typeof defaul == 'string' ? 'value="' + defaul + '"' : '') + " data-relaxngui-template='" + template + "' data-relaxngui-parent='" + path + "' data-relaxngui-path='" + tpath + "' class='relaxngui_cell' type='text'     pattern='([\\+]?[0-9]+)|(^!.*)'                                          title='" + (second.label != '' ? second.label : 'non-negative integer number') + "' id='" + id + "' placeholder='" + second.label + "'" + (second.min != undefined ? (" min='" + second.min + "'") : '') + (second.max != undefined ? (" max='" + second.max + "'") : '') + os + "></input>"));
      } else if (second.type == 'date') {
        node.append($("<input    data-relaxngui-visible='true'                                                                  " + (defaul && typeof defaul == 'string' ? 'value="' + defaul + '"' : '') + " data-relaxngui-template='" + template + "' data-relaxngui-parent='" + path + "' data-relaxngui-path='" + tpath + "' class='relaxngui_cell' type='text'     pattern='([0-9]{4}-(0[1-9]|1[012])-(0[1-9]|1[0-9]|2[0-9]|3[01]))|(^!.*)' title='" + (second.label != '' ? second.label : 'date') + "'                        id='" + id + "' placeholder='" + second.label + "'" + os + "></input>"));
      } else if (second.type == 'float') {
        node.append($("<input    data-relaxngui-visible='true'                                                                  " + (defaul && typeof defaul == 'string' ? 'value="' + defaul + '"' : '') + " data-relaxngui-template='" + template + "' data-relaxngui-parent='" + path + "' data-relaxngui-path='" + tpath + "' class='relaxngui_cell' type='text'     pattern='([\\+\\-]?[0-9]+([.][0-9]*)?|[.][0-9]+)|(^!.*)'                 title='" + (second.label != '' ? second.label : 'decimal number') + "'              id='" + id + "' placeholder='" + second.label + "'" + (second.min != undefined ? (" min='" + second.min + "'") : '') + (second.max != undefined ? (" max='" + second.max + "'") : '') + os + "></input>"));;
      } else if (second.type == 'bool') {
        node.append($("<input    data-relaxngui-visible='true'                                                                  " + (defaul && typeof defaul == 'string' ? 'value="' + defaul + '"' : '') + " data-relaxngui-template='" + template + "' data-relaxngui-parent='" + path + "' data-relaxngui-path='" + tpath + "' class='relaxngui_cell' type='checkbox'                                                                          title='" + (second.label != '' ? second.label : 'boolean') + "'                     id='" + id + "' placeholder='" + second.label + "'" + os + "></input>"));
      } else if (second.type == 'color') {
        let tnode = $("<div class='relaxngui_cell relaxngui_color_container'/>");
        tnode.append("<span class='round none'><input data-relaxngui-visible='true' data-relaxngui-template='" + template + "' data-relaxngui-parent='" + path + "' data-relaxngui-path='" + tpath + "' type='radio' name='" + id + "' value='' id='" + id + "checkbox_none'/><label for='" + id + "checkbox_none'></label></span>");
        $.each(datalist,function(didx,dname){
          tnode.append("<span class='round'><input data-relaxngui-visible='true' data-relaxngui-template='" + template + "' data-relaxngui-parent='" + path + "' data-relaxngui-path='" + tpath + "' type='radio' name='" + id + "' value='" + dname[0] + "' id='" + id + "checkbox_" + didx + "'/><label for='" + id + "checkbox_" + didx + "' style='color: " + dname[0] + ";'></label></span>");
        });
        node.append(tnode);
      } else if (second.type == 'text') {
        node.append($("<ol      data-relaxngui-visible='true' contenteditable='true' data-relaxngui-wrap='" + second.wrap + "' " + (defaul && typeof defaul == 'string' ? 'value="' + defaul + '"' : '') + " data-relaxngui-template='" + template + "' data-relaxngui-parent='" + path + "' data-relaxngui-path='" + tpath + "' class='relaxngui_cell'                                                                                          title='" + (second.label != '' ? second.label : '') + "'                            id='" + id + "' placeholder='" + second.label + "'" + os + "><li></li></ol>"));
      } else if (second.type == 'datalist') {
        var tnode = $("<select   data-relaxngui-visible='true' " + (defaul && typeof defaul == 'string' ? 'value="' + defaul + '"' : '') + "                                                                  data-relaxngui-template='" + template + "' data-relaxngui-parent='" + path + "' data-relaxngui-path='" + tpath + "' class='relaxngui_cell'                                                                                          title='" + (second.label != '' ? second.label : '') + "'                            id='" + id + "' size='1'" + os + "></select>");
        $.each(datalist,function(didx,dname){
          if (dname[1] == defaul)
            tnode.append('<option value="' + dname[1] + '" selected="selected">' + dname[0] + '</value>');
          else
            tnode.append('<option value="' + dname[1] + '">' + dname[0] + '</value>');
        });
        node.append(tnode);
      } else {
        node.append($("<input    data-relaxngui-visible='true' value=''                                                                                                                                        data-relaxngui-template='" + template + "' data-relaxngui-parent='" + path + "' data-relaxngui-path='" + tpath + "' class='relaxngui_cell' type='text'                                                                             title='" + (second.label != '' ? second.label : '') + "'                            id='" + id + "' readonly='readonly'" + os + "></input>"));
      }
    }
  }; //}}}
  var recshow_single = function(tag,ret,template,template_child,path,lencount,optional){ //{{{
    var node = $('<div class="relaxngui_row"/>');
    var first = { name: null, label: null, labeltype: '', default: null, visible: true, save: true, functional: true, onchange: null, oninit: null, ondelete: null, hint: null, unique: false };
    var second = {};
    var datalist = [];
    var retcount = 0;
    $.each(tag.attributes,function(k,v){
      if  (v.localName == 'name')                                                  { first.name       = v.nodeValue.replace(/:/,'\\:'); }
      if ((v.localName == 'label')      && (v.namespaceURI == 'http://rngui.org')) { first.label      = v.nodeValue; }
      if ((v.localName == 'labeltype')  && (v.namespaceURI == 'http://rngui.org')) { first.labeltype  = v.nodeValue; }
      if ((v.localName == 'default')    && (v.namespaceURI == 'http://rngui.org')) { first.default    = v.nodeValue; }
      if ((v.localName == 'visible')    && (v.namespaceURI == 'http://rngui.org')) { first.visible    = v.nodeValue == 'false' ? false : true; }
      if ((v.localName == 'save')       && (v.namespaceURI == 'http://rngui.org')) { first.save       = v.nodeValue == 'false' ? false : true; }
      if ((v.localName == 'onchange')   && (v.namespaceURI == 'http://rngui.org')) { first.onchange   = v.nodeValue; }
      if ((v.localName == 'oninit')     && (v.namespaceURI == 'http://rngui.org')) { first.oninit     = v.nodeValue; }
      if ((v.localName == 'ondelete')   && (v.namespaceURI == 'http://rngui.org')) { first.ondelete   = v.nodeValue; }
      if ((v.localName == 'hint')       && (v.namespaceURI == 'http://rngui.org')) { first.hint       = v.nodeValue; }
    });
    if (!first.save && tag.parentNode.localName != 'optional' && !tag.hasAttributeNS('http://rngui.org','ignore')) {
      console.warn('RelaxNGui: rngui:save="false" on "' + first.name + '" ignored, only allowed inside <optional> or with rngui:ignore, else the saved XML does not match the schema.');
      first.save = true;
    }

    $.each($(tag).children('anyName'), function(k,v) {
      if (v.hasAttributeNS('http://rngui.org','unique') && v.getAttributeNS('http://rngui.org','unique') == 'true') {
        first.unique = true;
      }
      if (v.hasAttributeNS('http://rngui.org','pattern')) {
        first.pattern = v.getAttributeNS('http://rngui.org','pattern');
      }
      if (v.hasAttributeNS('http://rngui.org','default')) {
        first.namedefault = v.getAttributeNS('http://rngui.org','default');
      }
      if (v.hasAttributeNS('http://rngui.org','readonly') && v.getAttributeNS('http://rngui.org','readonly') == 'true') {
        first.namereadonly = true;
      }
    });
    $.each($(tag).children('data[type=string]'), function(k,v) { second = labextract('string',v); });
    $.each($(tag).children('data[type=integer]'), function(k,v) { second = labextract('integer',v); });
    $.each($(tag).children('data[type=nonNegativeInteger]'), function(k,v) { second = labextract('nonNegativeInteger',v); });
    $.each($(tag).children('data[type=positiveInteger]'), function(k,v) { second = labextract('positiveInteger',v); });
    $.each($(tag).children('data[type=float]'), function(k,v) { second = labextract('float',v); });
    $.each($(tag).children('data[type=date]'), function(k,v) { second = labextract('date',v); });
    $.each($(tag).children('data[type=boolean]'), function(k,v) { second = labextract('bool',v); });
    $.each($(tag).children('text'), function(k,v) { second = labextract('text',v); });
    $.each($(tag).children('attribute[name=rngui-nonfunctional]'), function(k,v) { first.functional = false });
    $.each($(tag).children('choice, data[type=string] > choice'), function(k,v) {
      second = labextract('datalist',v);
      if (v.hasAttributeNS('http://rngui.org','href') && v.hasAttributeNS('http://rngui.org','extract')) {
        let href_url = v.getAttributeNS('http://rngui.org','href');
        if (href_url && typeof href_url == 'string' && href_url.match(/^javascript:/)) {
          href_url = href_url.replace(/^javascript:/,'');
          href_url = ceval ? ceval(href_url) : eval(href_url);
        }

        $.ajax({
          url: href_url,
          async: false,
          success: function(data) {
            var res = eval(v.getAttributeNS('http://rngui.org','extract'));
            $.each(res,function(i,n){
              datalist.push(n);
            });
          }
        });
      }
      if (v.hasAttributeNS('http://rngui.org','type')) {
        let t = v.getAttributeNS('http://rngui.org','type');
        if (typeof t == 'string' && t == 'color') {
          second.type = 'color';
        }
      }
      $.each($(v).children('value'), function(k,v) {
        datalist.push([v.hasAttributeNS('http://rngui.org','label') ? v.getAttributeNS('http://rngui.org','label') : v.textContent,v.textContent]);
      });
    });

    let holder = tag.localName == 'attribute' && first.label ? node : ret; // a shown attribute keeps them in its own row, ret is the element
    holder.attr('data-relaxngui-visible',String(first.visible));
    ret.attr('data-relaxngui-functional',String(first.functional));
    if (first.onchange) {
      holder.attr('data-relaxngui-onchange',first.onchange);
    }
    if (first.oninit) {
      holder.attr('data-relaxngui-oninit',first.oninit);
    }
    if (first.ondelete) {
      ret.attr('data-relaxngui-ondelete',first.ondelete);
    }
    if (second.filehandler) {
      ret.attr('data-relaxngui-filehandler',second.filehandler);
    }

    let labid = template_child ? '_' : Math.random().toString(36).slice(2); // templates have empty ids, ids are later added in addelements

    if (first.name && first.label) {
      node.append($("<label class='relaxngui_cell" + (optional && first.default == null && first.visible ? " optional": "") + "' style='min-width: " + lencount + "px' for='" + labid + "'>" + first.label + "</label><span class='relaxngui_cell'><i class='uidash-icon-value'></i></span>"));
    } else if (first.name) {
      // a tag without information is ignored
      node.addClass('relaxngui_hidden');
    } else if (first.label) {
      if (first.pattern) {
        node.append($("<input data-relaxngui-visible='true' data-relaxngui-template='" + template + "' data-relaxngui-parent='" + path + "' data-relaxngui-path='" + path + " > *[data-name]' class='relaxngui_cell' type='text' pattern='" + first.pattern + "' placeholder='" + first.label + "'" + (first.unique ? " data-relaxngui-unique='true'" : '') + "></input><span class='relaxngui_cell'><i class='uidash-icon-value'></i></span>"));
      } else if (first.labeltype == 'xml') {
        node.append($("<input data-relaxngui-visible='true' data-relaxngui-template='" + template + "' data-relaxngui-parent='" + path + "' data-relaxngui-path='" + path + " > *[data-name]' class='relaxngui_cell' type='text' pattern='^[a-zA-Z_][a-zA-Z0-9_\\-]*$' placeholder='" + first.label + "'" + (first.unique ? " data-relaxngui-unique='true'" : '') + "></input><span class='relaxngui_cell'><i class='uidash-icon-value'></i></span>"));
      } else {
        node.append($("<input data-relaxngui-visible='true' data-relaxngui-template='" + template + "' data-relaxngui-parent='" + path + "' data-relaxngui-path='" + path + " > *[data-name]' class='relaxngui_cell' type='text' pattern='^[a-z_][a-zA-Z0-9_]*$'       placeholder='" + first.label + "'" + (first.unique ? " data-relaxngui-unique='true'" : '') + "></input><span class='relaxngui_cell'><i class='uidash-icon-value'></i></span>"));
      }
      let nameinput = node.children('input').last();
      if (tag.hasAttributeNS('http://rngui.org','length')) { nameinput.addClass('relaxngui_length').css('--relaxngui-length',lencount + 'px'); } // width in css
      if (first.namedefault) { nameinput.attr('data-relaxngui-name-default',first.namedefault); } // evaluated in addelements, i.e. for every new entry
      if (first.namereadonly) { nameinput.attr('readonly','readonly').attr('tabindex','-1'); }
    }

    var tpath = (first.name ? (tag.localName == 'element' ? path + ' > ' + first.name : path + '[' + first.name + ']') : path + ' > *' );
    if (first.label) {
      recshow_data(node,first.default,tpath,datalist,second,template,path,optional,labid);
      if (!first.save) { node.find('[data-relaxngui-path="' + tpath + '"]').attr('data-relaxngui-save','false'); } // shown, but skipped by save
      if (tag.localName == 'attribute' && ret.hasClass('relaxngui_compact')) { // compact: a button instead of label and field, which stay (hidden) for save and content
        node.addClass('relaxngui_compact_attribute');
        let sel = node.children('select');
        let but = $('<button type="button" class="relaxngui_compact_button"/>').attr('data-relaxngui-label',first.label).text(sel.length > 0 ? sel.val() : first.label); // a choice shows its value
        if (tag.hasAttributeNS('http://rngui.org','length')) { but.css('min-width',length_fixed(tag.getAttributeNS('http://rngui.org','length')) + 'px'); }
        node.append(but);
      }
      if (!template) { // inside the label: button + label keep the width of the label column, like compact buttons
        let lab = node.children('label').first();
        if (lab.length > 0) { lab.prepend(action_button(tag)); } else { node.append(action_button(tag)); }
      }
      ret.append(node);
      retcount += 1;
    } else {
      if (tag.localName != 'element') { // its an attribute, simulate its empty-ness
        node.attr('data-relaxngui-template',String(template));
        node.attr('data-relaxngui-parent',path);
        node.attr('data-relaxngui-path',tpath);
        if ($(tag).children('value').length == 1) { // fixed value: not shown, but saved
          node.attr('data-relaxngui-visible','true').css('display','none').text($(tag).children('value').text());
        }
        ret.append(node);
        retcount += 1;
      }
    }
    if (first.hint) {
      var n  = $('<div class="relaxngui_hint"/>');
      var s1 = $('<em>Hint: </em>');
      var s2 = $('<span/>');
          s2.text(first.hint);

      n.append(s1);
      n.append(s2);
      ret.append(n);
      retcount += 1;
    }
    return retcount;
  } //}}}

  var choice_count = 0;
  var recshow = function(elements,template,template_child,path,attr) { //{{{
    if (template) { template_child = true; }

    // delete all elements with relaxngui:ignore
    if (attr.ignore) {
      var tele = $.grep(elements,function(tagv){
        var include = true;
        $.each(tagv.attributes,function(k,v){
          if ((v.localName == 'ignore') && (v.namespaceURI == 'http://rngui.org')) {
            include = false;
          }
        });
        return include;
      });
      elements = $(tele);
    }

    var ret = $('<div/>');

    var lencount = rec_lenextract(elements,(attr.optional || attr.group) ? attr.lencount : 0);
    $.each(elements,function(k,v){
      var tag = $(v)[0];
      if ((tag.localName == 'element') && (tag.namespaceURI == 'http://relaxng.org/ns/structure/1.0')) {
        if (attr.mode == 'even') { attr.mode = 'odd' } else { attr.mode = 'even'; }

        var xxx;
        if (template) {
          var yyy = $('<div data-relaxngui-level="' + attr.level + '" class="relaxngui_table ' + attr.mode + '" data-relaxngui-template="true" data-relaxngui-parent="' + path + '" data-relaxngui-path="' + (path == '' ? ' > '  + (typeof elements.attr('name') === 'undefined' ? '*' : elements.attr('name')) : path + ' > ' + (typeof $(tag).attr('name') === 'undefined' ? '*' : $(tag).attr('name'))) + '[data-main]">');
          xxx = $('<div class="relaxngui_template"><div data-type="del"></div><div data-type="mov"><div></div></div></div>');
          xxx.append(action_button(tag));
          xxx.append(yyy);
          ret.append(xxx);
          xxx = yyy;
        } else {
          if ($(tag).children().length == 0) {
            if (attr.mode == 'even') { attr.mode = 'odd' }
            else { attr.mode = 'even'; }
            xxx = $('<div data-relaxngui-level="' + attr.level + '" class="relaxngui_hidden relaxngui_table ' + attr.mode + '" data-relaxngui-template="false" data-relaxngui-parent="' + path + '" data-relaxngui-path="' + (path == '' ? ' > '  + elements.attr('name') : path + ' > ' + $(tag).attr('name')) + '[data-main]">');
          } else {
            xxx = $('<div data-relaxngui-level="' + attr.level + '" class="relaxngui_table ' + attr.mode + '" data-relaxngui-template="false" data-relaxngui-parent="' + path + '" data-relaxngui-path="' + (path == '' ? ' > '  + elements.attr('name') : path + ' > ' + $(tag).attr('name')) + '[data-main]">');
          }
          ret.append(xxx);
        }
        if (tag.attributes['ns']){
          xxx.attr('data-relaxngui-ns',tag.attributes['ns'].nodeValue);
        }
        if (attr.optional) { // like a group: header crossed out, removed on save while the optional is incomplete
          xxx.attr('data-relaxngui-optional',attr.optional);
        }

        if (tag.getAttributeNS('http://rngui.org','displaytype') == 'compact' && $(tag).find('element').length == 0) {
          xxx.addClass('relaxngui_compact'); // its attributes become buttons in the row of name/value
          if (tag.hasAttribute('name')) { xxx.addClass('relaxngui_compact_named'); } // buttons after the arrow, not before the name input
        }
        recshow_header(tag,xxx,attr.level);
        $(tag).children('attribute:not([name=rngui-nonfunctional])').add($(tag).children('optional').children('attribute')).each(function(l,w){
          var ttag = $(w)[0];
          var topt = attr.optional ? attr.optional : false;
          if (w.parentNode.localName == 'optional') { optcount += 1; topt = optcount; } // an optional attribute is saved only when filled out
          recshow_single(ttag,xxx,template,template_child,path + ' > ' + ($(tag).attr('name') ?? '*'),lencount,topt); // unnamed (anyName) elements: same * as their name and value
        });
        recshow_single(tag,xxx,template,template_child,path,lencount,attr.optional ? attr.optional : false);

        // stripes: header and rows are positions 1..n in the box (header in the box color, hints belong to their predecessor).
        // children continue at n+1, each flips the mode it gets: the first has the box color only for even n
        let stripes = xxx.children('.relaxngui_header, .relaxngui_row').length;
        let submode = stripes % 2 == 0 ? (attr.mode == 'even' ? 'odd' : 'even') : attr.mode;
        var sub;
        if (sub = recshow($(tag).children('element, zeroOrMore, optional, choice, group'),false,template_child,path + ' > ' + $(tag).attr('name'),{ ignore: attr.ignore, mode: submode, optional: attr.optional, level: attr.level + 1 })) {
          var inode = xxx.append(sub);
          if (template) {
            inode.find('[data-relaxngui-template]').each(function(j,t){
              $(t).attr('data-relaxngui-template',true);
            });
          }
        }
      } else if ((tag.localName == 'zeroOrMore') && (tag.namespaceURI == 'http://relaxng.org/ns/structure/1.0')) {
        if (attr.mode == 'even') { attr.mode = 'odd' } else { attr.mode = 'even'; }

        var label;
        $.each(tag.attributes,function(k,v){
          if ((v.localName == 'label') && (v.namespaceURI == 'http://rngui.org')) { label = v.nodeValue; }
        });
        var but = $('<button class="relaxngui_control">' + label + '</button>');
            but.on('click',function(ev){ addelements($(ev.target),$(ev.target).parent(),false); });

        ret.append(recshow($(tag).children(),true,template_child,path,{ ignore: attr.ignore, mode: attr.mode, level: attr.level }));
        ret.append($('<div class="relaxngui_entries"></div>')); // the entries of the list, between template and add button
        ret.append(but);
      } else if ((tag.localName == 'optional') && (tag.namespaceURI == 'http://relaxng.org/ns/structure/1.0')) {
        if (attr.mode == 'even') { attr.mode = 'odd' } else { attr.mode = 'even'; }

        optcount += 1; // id of this optional, all its fields are saved together or not at all
        ret.append(recshow($(tag).children('element, zeroOrMore, choice, group'),false,template_child,path,{ ignore: attr.ignore, mode: (attr.mode == 'even' ? 'odd' : 'even'), optional: optcount, level: attr.level + 1, lencount: lencount }));
      } else if ((tag.localName == 'group') && (tag.namespaceURI == 'http://relaxng.org/ns/structure/1.0')) {
        if (attr.mode == 'even') { attr.mode = 'odd' } else { attr.mode = 'even'; }

        let gnode = $('<div data-relaxngui-level="' + attr.level + '" class="relaxngui_table ' + attr.mode + '"' + (attr.optional ? ' data-relaxngui-optional="' + attr.optional + '"' : '') + '/>');
        recshow_header(tag,gnode,attr.level);
        let sub = recshow($(tag).children('element, zeroOrMore, optional, choice, group'),false,template_child,path,{ ignore: attr.ignore, mode: (attr.mode == 'even' ? 'odd' : 'even'), group: true, optional: attr.optional, level: attr.level + 1, lencount: lencount });
        if (sub) { gnode.append(sub); }
        ret.append(gnode);
      } else if ((tag.localName == 'choice') && (tag.namespaceURI == 'http://relaxng.org/ns/structure/1.0') && $(tag).children('element, zeroOrMore').length > 0) {
        let rngns = 'http://relaxng.org/ns/structure/1.0';
        let uins = 'http://rngui.org';
        let alts = $(tag).children('element, zeroOrMore').get();
        let cid = String(choice_count++);
        let sel = rng.createElementNS(rngns,'element');
            sel.setAttribute('name',tag.getAttributeNS(uins,'name'));
            sel.setAttributeNS(uins,'rngui:label',tag.getAttributeNS(uins,'label'));
            sel.setAttributeNS(uins,'rngui:onchange','self.relaxngui_choice(current_element)');
            sel.setAttributeNS(uins,'rngui:oninit','self.relaxngui_choice(ele)');
        let nf = rng.createElementNS(rngns,'attribute');
            nf.setAttribute('name','rngui-nonfunctional');
        sel.appendChild(nf);
        let ch = rng.createElementNS(rngns,'choice');
        alts.forEach((a,i) => {
          let v = rng.createElementNS(rngns,'value');
              v.setAttributeNS(uins,'rngui:label',a.getAttributeNS(uins,'choice_label') || (a.localName == 'element' ? a.getAttribute('name') : $(a).children('element').first().attr('name')));
              v.textContent = a.getAttributeNS(uins,'choice_value') || String(i);
          ch.appendChild(v);
        });
        sel.appendChild(ch);
        let snodes = recshow($(sel),template,template_child,path,attr);
        $(snodes).filter('.relaxngui_table').attr('data-relaxngui-choice-id',cid);
        ret.append(snodes);
        alts.forEach((a,i) => {
          let anode;
          if (a.localName == 'element') {
            let nodes = recshow($(a),template,template_child,path,attr);
            anode = $(nodes).filter('.relaxngui_table');
            ret.append(nodes);
          } else {
            if (attr.mode == 'even') { attr.mode = 'odd' } else { attr.mode = 'even'; }
            anode = $('<div data-relaxngui-level="' + attr.level + '" class="relaxngui_table ' + attr.mode + '"/>');
            recshow_header(a,anode,attr.level);
            anode.append(recshow($(a),false,template_child,path,{ ignore: attr.ignore, mode: (attr.mode == 'even' ? 'odd' : 'even'), level: attr.level + 1 }));
            ret.append(anode);
          }
          anode.attr('data-relaxngui-choice',a.getAttributeNS(uins,'choice_value') || String(i));
          anode.attr('data-relaxngui-choice-of',cid);
          anode.attr('data-relaxngui-visible',i == 0 ? 'true' : 'false');
        });
      }
      $(tag).children().each((_,ele) => {
        if ((ele.localName == 'script') && (ele.namespaceURI == 'http://rngui.org')) {
          let scr = $('<script/>');
              scr.text($(ele).text());
          ret.append(scr);
        }
      });
    });
    return ret.children().length > 0 ? ret.children() : undefined;
  }; //}}}

  var rng_elements = function(ele,repeated=false) { //{{{
    // child elements of a schema element, through wrappers: [[element,repeated],...]
    let ret = [];
    $(ele).children().each((_,c) => {
      if (c.localName == 'element') {
        ret.push([c,repeated]);
      } else if (['zeroOrMore','oneOrMore','optional','group','interleave','choice'].includes(c.localName)) {
        ret = ret.concat(rng_elements(c,repeated || c.localName == 'zeroOrMore' || c.localName == 'oneOrMore'));
      }
    });
    return ret;
  }; //}}}
  var rng_find = function(path) { //{{{
    // schema element for a path, e.g. ' > groups > group'
    let names = path.split(' > ').filter((n) => n != '');
    let ele = rng.documentElement;
    if (ele.getAttribute('name') != names[0]) { return undefined; }
    for (let n of names.slice(1)) {
      let found = rng_elements(ele).find(([e,_]) => n == '*' ? !e.hasAttribute('name') : e.getAttribute('name') == n);
      if (!found) { return undefined; }
      ele = found[0];
    }
    return ele;
  }; //}}}
  var rng_ns = function(ele) { //{{{
    // the namespace of a schema element: its own ns attribute, or the one of the closest ancestor in the schema
    for (let e = ele; e && e.nodeType == 1; e = e.parentNode) {
      if (e.hasAttribute('ns')) { return e.getAttribute('ns'); }
    }
    return undefined;
  }; //}}}

  this.save_raw = function() { //{{{
    var xml;
    var curr;
    var drop = []; // elements of incomplete optionals
    var pending = []; // attributes of an unnamed element, it is only created at its name
    var tar = target.find('[data-relaxngui-path][data-relaxngui-visible=true]:not([data-relaxngui-template=true]):not([data-relaxngui-save=false])').filter(function(){
      return $(this).parents('[data-relaxngui-visible=false]').length == 0;
    });
    if (tar.length == 0) { // when empty, no xml set
      let root = rng.documentElement;
      let name = root.getAttribute('name');
      let ns = root.getAttribute('ns');
      if (name) {
        xml = $XR('<' + name + (ns ? ' xmlns="' + ns + '"' : '') + '/>');
      }
    }
    for (var i = 0; i<tar.length;) {
      var path = $(tar[i]).attr('data-relaxngui-path');
      var parent_path = $(tar[i]).attr('data-relaxngui-parent');
      var parent_ns = $(tar[i]).attr('data-relaxngui-ns');
      if (i == 0) {
        var par = path.replace(/\[data-main\]/,'').replace(/ > /,'');
        if (typeof parent_ns !== 'undefined' && parent_ns != undefined && parent_ns != null && parent_ns != '') {
          xml = $XR('<' + par + ' xmlns="' + parent_ns + '"/>');
        } else {
          xml = $XR('<' + par + '/>');
        }
      } else {
        var ma = path.match(/([^\s]+)$/)[1];
        var att;
        if (ma.match(/\*\[data-main\]/)) {
          pending = [];
        } else if (ma.match(/\[data-main\]/)) {
          var par = ma.replace(/\[data-main\]/,'');
          var pp = $(parent_path,xml);
          parent_ns = pp[0].namespaceURI;
          let exp = '';
          if ($(tar[i]).attr('data-relaxngui-functional') == 'false') {
            exp = ' rngui-nonfunctional="true"';
          }

          if (typeof parent_ns !== 'undefined' && parent_ns != undefined && parent_ns != null && parent_ns != '') {
            var curr = $($XR('<' + par + ' xmlns="' + parent_ns + '"' + exp + '/>').documentElement);
          } else {
            var curr = $($XR('<' + par + exp + '/>').documentElement);
          }
          pp.last().append(curr);
          if ($(tar[i]).is('[data-relaxngui-optional]') && !optional_complete(tar[i])) {
            drop.push(curr);
          }
        } else if (ma.match(/\[data-name\]/)) {
          if ($(tar[i]).get_val() && tar[i].checkValidity()) {
            var pp = $(parent_path,xml);
            parent_ns = pp[0].namespaceURI;
            if (typeof parent_ns !== 'undefined' && parent_ns != undefined && parent_ns != null && parent_ns != '') {
              var nn =  $($XR('<' + $(tar[i]).get_val() + ' xmlns="' + parent_ns + '"/>').documentElement).text($(tar[i+1]).get_val());
            } else {
              var nn =  $($XR('<' + $(tar[i]).get_val() + '/>').documentElement).text($(tar[i+1]).get_val());
            }
            pending.forEach(([k,v]) => nn.attr(k,v));
            pp.last().append(nn);
          }
          i+=1;
        } else if (ma.match(/\]$/) && $(tar[i]).attr('data-optional') == 'true' && $(tar[i]).get_val() == '') {
          // empty optional attribute, not saved
        } else if (att = ma.match(/^\*\[([^\]]+)\]$/)) {
          pending.push([att[1].replace(/\\/,''),$(tar[i]).get_val()]);
        } else if (att = ma.match(/\[([^\]]+)\]$/)) {
          att[1] = att[1].replace(/\\/,'');
          $(parent_path + ':last-child',xml).last().attr(att[1],$(tar[i]).get_val());
        } else {
          if ($(tar[i]).attr('data-optional') == 'true' && ($(tar[i]).get_val() == '' || !optional_complete(tar[i]))) {
            $(path + ':last-child',xml).last().remove();
          } else {
            $(path + ':last-child',xml).last().text($(tar[i]).get_val())
          }
        }
      }
      i+=1;
    }
    drop.forEach((d) => d.remove());
    $('*',xml).each((i,ele) => {
      if (ele.parentNode) {
        if (ele.parentNode.namespaceURI == ele.namespaceURI) {
          ele.removeAttribute('xmlns');
        }
      }
    });
    return xml;
  }; //}}}
  this.save_raw_object = function() { //{{{
    var root;
    var last = {};
    var drop = []; // nodes of incomplete optionals
    var pending = {}; // attributes of an unnamed element, it is only created at its name
    var tar = target.find('[data-relaxngui-path][data-relaxngui-visible=true]:not([data-relaxngui-template=true]):not([data-relaxngui-save=false])').filter(function(){
      return $(this).parents('[data-relaxngui-visible=false]').length == 0;
    });
    var mknode = function(name,parent,multi) {
      var node = { name: name, attrs: {}, children: [], text: undefined, parent: parent, multi: multi };
      if (parent) { parent.children.push(node); }
      return node;
    };
    var multi_rng = function(ele) { // children can share a name: repeated (zeroOrMore, oneOrMore) elements without unique names
      if (!ele) { return false; }
      return rng_elements(ele).some(([e,repeated]) => repeated && $(e).children('anyName').filter((_,a) => a.getAttributeNS('http://rngui.org','unique') == 'true').length == 0);
    };
    if (tar.length == 0) { // when empty, only the root
      let name = rng.documentElement.getAttribute('name');
      if (name) {
        root = mknode(name,undefined,multi_rng(rng.documentElement));
      }
    }
    for (var i = 0; i<tar.length;) {
      var path = $(tar[i]).attr('data-relaxngui-path');
      var parent_path = $(tar[i]).attr('data-relaxngui-parent');
      if (i == 0) {
        var par = path.replace(/\[data-main\]/,'').replace(/ > /,'');
        root = mknode(par,undefined,multi_rng(rng_find(path.replace(/\[data-main\]$/,''))));
        last[path.replace(/\[data-main\]$/,'')] = root;
      } else {
        var ma = path.match(/([^\s]+)$/)[1];
        var att;
        if (ma.match(/\*\[data-main\]/)) {
          pending = {};
        } else if (ma.match(/\[data-main\]/)) {
          var par = ma.replace(/\[data-main\]/,'');
          var pp = last[parent_path];
          if (pp) {
            var curr = mknode(par,pp,multi_rng(rng_find(path.replace(/\[data-main\]$/,''))));
            if ($(tar[i]).attr('data-relaxngui-functional') == 'false') {
              curr.attrs['rngui-nonfunctional'] = 'true';
            }
            last[path.replace(/\[data-main\]$/,'')] = curr;
            if ($(tar[i]).is('[data-relaxngui-optional]') && !optional_complete(tar[i])) {
              drop.push(curr);
            }
          }
        } else if (ma.match(/\[data-name\]/)) {
          if ($(tar[i]).get_val() && tar[i].checkValidity()) {
            var pp = last[parent_path];
            if (pp) {
              var nn = mknode($(tar[i]).get_val(),pp,false);
              var val = $(tar[i+1]).get_val();
              nn.text = val === undefined ? '' : String(val);
              nn.attrs = pending;
            }
          }
          i+=1;
        } else if (ma.match(/\]$/) && $(tar[i]).attr('data-optional') == 'true' && $(tar[i]).get_val() == '') {
          // empty optional attribute, not saved
        } else if (att = ma.match(/^\*\[([^\]]+)\]$/)) {
          var val = $(tar[i]).get_val();
          if (val !== undefined) {
            pending[att[1].replace(/\\/,'')] = String(val);
          }
        } else if (att = ma.match(/\[([^\]]+)\]$/)) {
          att[1] = att[1].replace(/\\/,'');
          var pp = last[parent_path];
          var val = $(tar[i]).get_val();
          if (pp && val !== undefined) {
            pp.attrs[att[1]] = String(val);
          }
        } else {
          var curr = last[path];
          if (curr) {
            if ($(tar[i]).attr('data-optional') == 'true' && ($(tar[i]).get_val() == '' || !optional_complete(tar[i]))) {
              curr.parent.children.splice(curr.parent.children.indexOf(curr),1);
              delete last[path];
            } else {
              var val = $(tar[i]).get_val();
              curr.text = val === undefined ? '' : String(val);
            }
          }
        }
      }
      i+=1;
    }
    drop.forEach((d) => {
      let idx = d.parent.children.indexOf(d);
      if (idx >= 0) { d.parent.children.splice(idx,1); }
    });
    var convert = function(node) {
      var obj = {};
      $.each(node.attrs,function(k,v){
        obj['@' + k] = v;
      });
      node.children.forEach((child) => {
        var c = convert(child);
        if (node.multi) { // children can share a name, always an array
          if (obj[child.name] === undefined) { obj[child.name] = []; }
          obj[child.name].push(c);
        } else if (obj[child.name] === undefined) {
          obj[child.name] = c;
        } else {
          if (!Array.isArray(obj[child.name])) {
            obj[child.name] = [obj[child.name]];
          }
          obj[child.name].push(c);
        }
      });
      if (node.text !== undefined) { // a string, maybe empty
        if (Object.keys(obj).length == 0) {
          return node.text;
        }
        obj['#text'] = node.text;
      } else if (Object.keys(obj).length == 0) { // should have children, but has none
        return node.multi ? [] : {};
      }
      return obj;
    };
    return root ? convert(root) : {};
  }; //}}}
  this.save = function() { //{{{
    return self.save_raw();
  } //}}}
  this.save_text = function() { //{{{
    return $(self.save()).serializePrettyXML();
  } //}}}
  this.save_json = function() { //{{{
    return JSON.stringify(self.save_object(),null,2);
  } //}}}
  this.save_object = function() { //{{{
    return self.save_raw_object();
  } //}}}

  var suspend_events = false;
  var choice_active = function(node,root) { //{{{
    return $(node).parentsUntil(root).addBack().filter('[data-relaxngui-choice-of]').toArray().every((w) => {
      let sel = $(w).siblings('[data-relaxngui-choice-id="' + $(w).attr('data-relaxngui-choice-of') + '"]').first().children('.relaxngui_row').find('select').first();
      return sel.get_val() == $(w).attr('data-relaxngui-choice');
    });
  }; //}}}
  var content_locate = function(ele,path) { //{{{
    let segs = path.replace(/\[[^\]]+\]$/,'').split(' > ').filter((s) => s != '');
    let anc = [];
    for (let a = ele; a && a.nodeType == 1 && anc.length < segs.length; a = a.parentNode) { anc.unshift(a); }
    let cur = target;
    let prefix = '';
    segs.forEach((s,i) => {
      prefix += ' > ' + s;
      let idx = $(anc[i]).prevAll().filter((_,p) => s == '*' || p.localName == anc[i].localName).length;
      let prev = cur;
      cur = prev.find('[data-relaxngui-path="' + prefix + '[data-main]"][data-relaxngui-template="false"]').filter((_,t) => choice_active(t,prev)).eq(idx);
    });
    return cur;
  }; //}}}
  this.content = function(data) { //{{{
    suspend_events = true;
    if (!(data instanceof XMLDocument)) { // data has to be XMLDocument //{{{
      data = $XR($(data).serializeXML());
    } //}}}

    if (data) {
      var x = $(data).serializePrettyXML();
      x = x.replace(/<\?[^>]+>/g, "");
      x = x.trim();
      y = $(self.save()).serializePrettyXML();
      if (x != y) {
        console.info('RelaxnGUI: XML changed.');
        target.find('.relaxngui_dyn').remove();
        target.find('[data-relaxngui-loaded]').removeAttr('data-relaxngui-loaded'); // fields filled from data, see relaxngui_value_if_loaded
        target.find('[data-relaxngui-path]').each(function(k,pa){
          var path = $(pa).attr('data-relaxngui-path');
          if ($(pa).attr('data-relaxngui-template') != 'true' && !choice_active(pa,target)) { return; }
          if (!path.match(/data-\w+\]$/)) {
            if ($(pa).attr('data-relaxngui-template') == 'true' && path.match(/\*$/)) {
              $(data).find(path).each(function(index,ele){
                let tab = content_locate(ele,path);
                tab.find('[data-relaxngui-path="' + path + '[data-name]"][data-relaxngui-template="false"]').first().set_val(ele.localName);
                tab.find('[data-relaxngui-path="' + path + '"][data-relaxngui-template="false"]').first().set_val($(ele).text());
              });
            } else if ($(pa).attr('data-relaxngui-template') == 'true' && !path.match(/\*$/)) {
              $(data).find(path).each(function(index,ele){
                var att;
                var val;
                if (att = path.match(/(.*)\[([^\]]+)\]$/)) {
                  val = $(ele).attr(att[2]);
                } else {
                  val = $(ele).text();
                }
                if (val && val != '') {
                  var t = content_locate(ele,path).find('[data-relaxngui-path="' + path + '"][data-relaxngui-template="false"]').first();
                  t.set_val(val);
                  t.attr('data-relaxngui-loaded','true');
                  if (t.attr('data-optional') == 'true') {
                    t.siblings('label').removeClass('optional');
                  }
                }
              });
            } else {
              var att;
              var val;
              if (att = path.match(/(.*)\[([^\]]+)\]$/)) {
                val = $(data).find(att[1]).attr(att[2]);
              } else {
                val = $(data).find(path).text();
              }
              if (val && val != '') {
                var t = target.find('[data-relaxngui-path="' + path + '"]').filter((_,e) => choice_active(e,target));
                t.set_val(val);
                t.attr('data-relaxngui-loaded','true');
                if (t.attr('data-optional') == 'true') {
                  t.siblings('label').removeClass('optional');
                }
              }
            }
          } else {
            if ($(pa).attr('data-relaxngui-template') == 'true') {
              var dpath = path.replace(/\[data-main\]$/,'');
              var ppath = dpath.replace(/ > [^>]+$/,'');
              $(data).find(dpath).each(function(ke,ele){
                var tab = content_locate(ele.parentNode,ppath);
                var but = tab.find('.relaxngui_template > [data-relaxngui-path="' + path + '"][data-relaxngui-template="true"]').filter((_,t) => choice_active(t,tab)).first().parent().nextAll('.relaxngui_control').first();
                if (but.length > 0) {
                  if (but.attr('disabled')) {
                    but.removeAttr('disabled');
                    addelements(but,but.parent(),true);
                    but.attr('disabled','disabled');
                  } else {
                    addelements(but,but.parent(),true);
                  }
                }
              });
            }
          }
        });
        self.set_checkpoint();
      }
      target.find('.relaxngui_table.closed_conditional').each(function(k,e) {
        $(e).find('input:not([readonly]), [contenteditable]:not([readonly])').each(function(l,f) {
          if ($(f).get_val() != '') {
            $(e).removeClass('closed');
          }
        });
      });
      optional_refresh(target);

      $('[data-relaxngui-oninit]',target).each((i,ele) => {
        let ev = $(ele).attr('data-relaxngui-oninit');
        if ($(ele).is('.relaxngui_row')) { // an attribute
          relaxngui_init_element = $(ele).find('[data-relaxngui-path]').first();
          relaxngui_init_target = relaxngui_init_element.attr('data-relaxngui-path');
        } else {
          relaxngui_init_target = $(ele).attr('data-relaxngui-path').replace(/\[data-main\]/,'');
          relaxngui_init_element = $(ele).find('[data-relaxngui-path="' + relaxngui_init_target + '"]').first();
        }
        eval(ev);
      });
      compact_refresh(target);
    }
    suspend_events = false;
  }; //}}}
  var object_to_xml = function(obj) { //{{{
    // the inverse of save_object: '@name' keys become attributes, '#text' the
    // text, arrays repeated elements. The root name is not in the object, it
    // comes from the schema, as do the namespaces
    let doc = document.implementation.createDocument(null,null,null);
    let build = (name,value,path,pns) => {
      let sele = rng_find(path);
      let ns = sele ? rng_ns(sele) : pns;
      let ele;
      try {
        ele = ns ? doc.createElementNS(ns,name) : doc.createElement(name);
      } catch(e) {
        console.warn('RelaxNGui: "' + name + '" is no XML name, skipped.');
        return undefined;
      }
      if (value === null || value === undefined) { return ele; }
      if (typeof value != 'object') {
        ele.textContent = String(value);
        return ele;
      }
      Object.keys(value).forEach((k) => {
        let v = value[k];
        if (k == '#text') {
          ele.appendChild(doc.createTextNode(String(v)));
        } else if (k.startsWith('@')) {
          try {
            ele.setAttribute(k.slice(1),String(v));
          } catch(e) {
            console.warn('RelaxNGui: "' + k.slice(1) + '" is no XML name, skipped.');
          }
        } else {
          (Array.isArray(v) ? v : [v]).forEach((item) => {
            let c = build(k,item,path + ' > ' + k,ns);
            if (c) { ele.appendChild(c); }
          });
        }
      });
      return ele;
    };
    let name = rng.documentElement.getAttribute('name');
    doc.appendChild(build(name,obj,' > ' + name,undefined));
    return doc;
  }; //}}}
  this.content_object = function(obj) { //{{{
    self.content(object_to_xml(obj));
  }; //}}}
  this.content_json = function(text) { //{{{
    self.content_object(JSON.parse(text));
  }; //}}}

  (function($) { //{{{
    $.fn.movelements = function(item) {
      var item = item;
      var pos;

      this.on("mousedown", function(e) {
        item.addClass('moveable');
        pos = e.originalEvent.pageY;
        $(document).one("mouseup", function(e) {
          item.removeClass('moveable');
          e.preventDefault();
          item.trigger('relaxngui_move');
        });
        e.preventDefault();
      });

      $(document).on("mousemove", function(e) {
        if (!item.hasClass('moveable'))
          return;

        var prev = item.prev('.relaxngui_dyn');
        var next = item.next('.relaxngui_dyn');

        if (prev.length > 0 && e.originalEvent.pageY < prev.offset().top + prev.outerHeight()) {
          $(prev).before($(item));
          pos = e.originalEvent.pageY;
        } else if (next.length > 0 && e.originalEvent.pageY > next.offset().top) {
          $(next).after($(item));
          pos = e.originalEvent.pageY;
        }

        e.preventDefault();
      });
    }
  })(jQuery); //}}}

  // stuff to determine if user changed something
  var orig = '';
  this.set_checkpoint = function() { //{{{
    orig = self.save_text();
  } //}}}
  this.has_changed = function() { //{{{
    if (orig != self.save_text()) {
      return true;
    } else {
      return false;
    }
  } //}}}

  if ($('#relaxngui_ruler').length == 0) {
    $('body').prepend($('<span id="relaxngui_ruler" style="position: absolute; visibility: hidden; white-space: nowrap;"></span>'));
  }

  target.append(recshow($(rng.documentElement),false,false,'',{ ignore: ignore, mode: 'even', level: 0}));
  optional_refresh(target);

  var self = this;

  var relaxngui_init_target;
  var relaxngui_init_element;
  // what to show/hide for a path: an element (its [data-main]) or, for a path ending in [attr], the row of the attribute;
  // inside a zeroOrMore entry first in the entry of field what, so that every entry switches its own
  var visibility_targets = function(what,arg) { //{{{
    let path = ' ' + arg.trim();
    let find = (s) => path.match(/\]$/) ? $('[data-relaxngui-path="' + path + '"]',s).closest('.relaxngui_row') : $('[data-relaxngui-path="' + path + '[data-main]"]',s);
    if (what && $(what).length > 0) {
      let res = find(optional_scope(what));
      if (res.length > 0) { return res; }
    }
    return find(target);
  }; //}}}
  var init_value = function() { //{{{
    if (relaxngui_init_element && relaxngui_init_element.length > 0) { return relaxngui_init_element.get_val(); }
    return $('[data-relaxngui-path="' + relaxngui_init_target + '"]',target).get_val();
  }; //}}}
  this.relaxngui_value_if_loaded = function(val,...args) { //{{{
    // for rngui:oninit: set the initialised field to val, if one of the paths was filled by content() (in the same list entry)
    let scope = relaxngui_init_element && relaxngui_init_element.length > 0 ? optional_scope(relaxngui_init_element) : target;
    let loaded = args.some((arg) => $('[data-relaxngui-path="' + ' ' + arg.trim() + '"][data-relaxngui-loaded=true]',scope).length > 0);
    if (loaded && relaxngui_init_element) { relaxngui_init_element.set_val(val); }
  } //}}}
  this.relaxngui_visible = function(what,...args) { //{{{
    let curval = init_value();
    if (what == curval) {
      args.forEach((arg, i) => {
        visibility_targets(relaxngui_init_element,arg).attr('data-relaxngui-visible','true');
      });
    }
  } //}}}
  this.relaxngui_hidden = function(what,...args) { //{{{
    let curval = init_value();
    if (what == curval) {
      args.forEach((arg, i) => {
        visibility_targets(relaxngui_init_element,arg).attr('data-relaxngui-visible','false');
      });
    }
  } //}}}

  this.relaxngui_switch_visibility = function(what,val,...args) { //{{{
    let curval = what.get_val();
    args.forEach((arg, i) => {
      visibility_targets(what,arg).attr('data-relaxngui-visible',val == curval ? 'true' : 'false');
    });
  } //}}}
  this.relaxngui_hide = function(what,val,...args) { //{{{
    let curval = what.get_val();
    if (val == curval) {
      args.forEach((arg, i) => {
        visibility_targets(what,arg).attr('data-relaxngui-visible','false');
      });
    }
  } //}}}
  this.relaxngui_show = function(what,val,...args) { //{{{
    let curval = what.get_val();
    if (val == curval) {
      args.forEach((arg, i) => {
        visibility_targets(what,arg).attr('data-relaxngui-visible','true');
      });
    }
  } //}}}

  this.relaxngui_choice = function(what) { //{{{
    let tab = $(what).closest('[data-relaxngui-choice-id]');
    let val = tab.children('.relaxngui_row').find('select').first().get_val();
    tab.siblings('[data-relaxngui-choice-of="' + tab.attr('data-relaxngui-choice-id') + '"]').each((_,w) => {
      $(w).attr('data-relaxngui-visible',$(w).attr('data-relaxngui-choice') == val ? 'true' : 'false');
    });
  }; //}}}
  this.relaxngui_toggle = function(...args) { //{{{
    args.forEach((arg, i) => {
      arg = ' ' + arg.trim() + '[data-main]';
      let par = $('[data-relaxngui-path="' + arg + '"]',target);
      let vis = par.attr('data-relaxngui-visible');
      if (vis == 'true') {
        par.attr('data-relaxngui-visible','false');
      } else {
        par.attr('data-relaxngui-visible','true');
      }
    });
  }; //}}}

  // always bind on with custom postfix
  // always unbind before bind, to not have pile up the binds, expecially because we redo Relaxngui every time something has changed

  target.unbind('click.relaxngui');
  target.on('click.relaxngui','.relaxngui_header.fold',function(){
    $(this).parent().toggleClass('closed');
  });

  var lastval;
  target.unbind('keydown.relaxngui');
  target.on('keydown.relaxngui','input[pattern]',function(ev){
    let input = $(this);
    lastval = input.val();
  });

  target.unbind('input.relaxngui.force');
  target.on('input.relaxngui.force','input[pattern]:not([data-relaxngui-lax-pattern])',function(ev){
    let input = $(this);
    let pattern = new RegExp(input.attr('pattern'));
    if (!(input.val() == '') && !pattern.test(input.val())) {
      input.val(lastval);
    }
  });
  target.unbind('input.relaxngui.noforce');
  target.on('input.relaxngui.noforce','input[pattern][data-relaxngui-lax-pattern]',function(ev){
    let target = this;
    let input = $(target);
    let pattern = new RegExp(input.attr('pattern'));
    if (!(input.val() == '') && !pattern.test(input.val())) {
      target.setCustomValidity('Invalid pattern');
      input.addClass('invalid');
    } else {
      target.setCustomValidity('');
      input.removeClass('invalid');
    }
  });

  target.unbind('input.relaxngui.optional change.relaxngui.optional');
  target.on('input.relaxngui.optional change.relaxngui.optional','[data-optional="true"][data-relaxngui-optional]',function(ev){
    optional_refresh(optional_scope(this));
  });

  target.unbind('input.relaxngui.unique');
  target.on('input.relaxngui.unique','[data-relaxngui-unique="true"]',function(ev){
    checkuniqueness($(ev.currentTarget).closest('.relaxngui_dyn').parent(),this);
  });

  target.unbind('click.relaxngui.action');
  target.on('click.relaxngui.action','[data-type=act]',function(ev){
    if (getComputedStyle(ev.currentTarget).pointerEvents == 'none') { return; } // greyed out, but keyboard may still reach it
    let current_element = $(ev.currentTarget);
    let entry = current_element.closest('.relaxngui_row, .relaxngui_dyn'); // in a row the button is inside the label
    eval(current_element.attr('data-relaxngui-action-handler'));
  });
  target.unbind('click.file.button');
  target.on('click.file.button','button.file',function(ev){
    let id = ev.currentTarget.id.replace(/_button/,'');
    document.getElementById(id + '_file').click();
  });
  var info = function(anchor,text,positions) { //{{{
    // info boxes: uidash bubble (uidash_dialogue.js) pointing at anchor
    // positions: preferred uidash_dialogue positions, e.g. 'top-left' = below anchor
    $('body > ui-dialogue.relaxngui_info').remove();
    let dlg = $('<ui-dialogue class="relaxngui_info" data-background="important"></ui-dialogue>');
    if (positions) { dlg.attr('data-positions',positions); }
    dlg.text(text);
    $('body').append(dlg);
    uidash_dialogue(dlg,anchor);
  }; //}}}

  // download and action buttons are greyed out by css (pointer-events: none) for invalid or empty content.
  // keep them out of the tab order: checked right before tab moves the focus
  target.unbind('keydown.relaxngui.greyed');
  target.on('keydown.relaxngui.greyed',function(ev){
    if (ev.key != 'Tab') { return; }
    target.find('button.download, [data-type=act]').each((_,b) => {
      b.tabIndex = getComputedStyle(b).pointerEvents == 'none' ? -1 : 0;
    });
  });
  target.unbind('click.file.download');
  target.on('click.file.download','button.download',function(ev){
    if (getComputedStyle(ev.currentTarget).pointerEvents == 'none') { return; } // greyed out, but keyboard may still reach it
    let id = ev.currentTarget.id.replace(/_download/,'');
    let url = document.getElementById(id).value;
    fetch(url).then(res => {
      if (!res.ok) { throw new Error(res.status + ' ' + res.statusText); }
      return res.blob();
    }).then(blob => {
      let a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = url.replace(/[?#].*/,'').replace(/\/+$/,'').replace(/.*\//,'') || 'download';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }).catch(err => {
      info(ev.currentTarget,'Download of ' + url + ' failed: ' + err.message,'top-left top-middle top-right');
    });
  });

  target.unbind('change.file');
  target.on('change.file','input:file',function(ev){
    let id = ev.currentTarget.id.replace(/_file/,'');
    if (typeof window.FileReader !== 'function') {
      info(document.getElementById(id + '_button') || document.getElementById(id),'FileReader not yet supported');
      return;
    }
    let file = document.getElementById(id + '_file').files[0];
    let content = new FileReader();
    content.onload = function(){
      let current_element = $(ev.currentTarget);
      let res = eval(current_element.parents('[data-relaxngui-filehandler]').attr('data-relaxngui-filehandler'));
      $(document.getElementById(id)).val(res);
      target.trigger('relaxngui_change');
    }
    content.onerror = function(){ }
    content.onabort = function(){ }
    content.readAsArrayBuffer(file);
  });

  var compact_refresh = function(scope) { //{{{
    // the buttons of compact choices show the current value
    $(scope).find('.relaxngui_compact_attribute > select[data-relaxngui-path]').each((_,s) => {
      $(s).siblings('.relaxngui_compact_button').text($(s).get_val());
    });
  }; //}}}
  var attribute_onchange = function(current_element) { //{{{
    // an attribute keeps its onchange in its own row, current_element_main is its element
    let row = current_element.closest('.relaxngui_row[data-relaxngui-onchange]');
    if (row.length > 0) {
      let current_element_main = row.closest('.relaxngui_table');
      eval(row.attr('data-relaxngui-onchange'));
    }
  }; //}}}

  target.unbind('input.relaxngui.radio');
  target.on('input.relaxngui.radio','input:radio',function(ev){
    if (suspend_events) return;
    let pp = $(ev.currentTarget).attr('data-relaxngui-path') + '[data-main]';
    let current_element = $(ev.currentTarget);
    let current_element_main = $('[data-relaxngui-path="' + pp + '"]',target);
    if (current_element_main.is("[data-relaxngui-onchange]")) {
      eval(current_element_main.attr('data-relaxngui-onchange'));
    }
    attribute_onchange(current_element);
    target.trigger('relaxngui_change');
  });

  target.unbind('change.relaxngui');
  target.on('change.relaxngui','select',function(ev){
    if (suspend_events) return;
    let pp = $(ev.currentTarget).attr('data-relaxngui-path') + '[data-main]';
    let current_element = $(ev.currentTarget);
    let current_element_main = $('[data-relaxngui-path="' + pp + '"]',target);
    if (current_element_main.is("[data-relaxngui-onchange]")) {
      eval(current_element_main.attr('data-relaxngui-onchange'));
    }
    attribute_onchange(current_element);
    target.trigger('relaxngui_change');
  });
  target.unbind('blur.relaxngui');
  target.on('blur.relaxngui','input, [contenteditable]',function(ev){
    if (suspend_events) return;
    let pp = $(ev.currentTarget).attr('data-relaxngui-path') + '[data-main]';
    let current_element = $(ev.currentTarget);
    let current_element_main = $('[data-relaxngui-path="' + pp + '"]',target);
    if (current_element_main.is("[data-relaxngui-onchange]")) {
      eval(current_element_main.attr('data-relaxngui-onchange'));
    }
    attribute_onchange(current_element);
    target.trigger('relaxngui_change');
  });
  target.unbind('keypress.relaxngui');
  target.on('keypress.relaxngui','input',function(ev){
    if (suspend_events) return;
    if (ev.keyCode == 13) {
      let pp = $(ev.currentTarget).attr('data-relaxngui-path') + '[data-main]';
      let current_element = $(ev.currentTarget);
      let current_element_main = $('[data-relaxngui-path="' + pp + '"]',target);
      if (current_element_main.is("[data-relaxngui-onchange]")) {
        eval(current_element_main.attr('data-relaxngui-onchange'));
      }
      attribute_onchange(current_element);
      target.trigger('relaxngui_change');
    }
  });

  // compact attributes: the button edits the hidden field of its row, so change events, save and content work as usual
  target.unbind('change.relaxngui.compact');
  target.on('change.relaxngui.compact','.relaxngui_compact_attribute > select',function(ev){
    $(ev.currentTarget).siblings('.relaxngui_compact_button').text($(ev.currentTarget).get_val());
  });
  target.unbind('mouseenter.relaxngui.compact');
  target.on('mouseenter.relaxngui.compact','button.relaxngui_compact_button',function(ev){
    let field = $(ev.currentTarget).siblings('[data-relaxngui-path]').first();
    $(ev.currentTarget).attr('title',field.is('select') ? field.find('option:selected').text() : field.get_val()); // a choice shows its rngui:label
  });
  target.unbind('click.relaxngui.compact');
  target.on('click.relaxngui.compact','button.relaxngui_compact_button',function(ev){
    let button = $(ev.currentTarget);
    let field = button.siblings('[data-relaxngui-path]').first();
    if (field.is('select')) { // choice: uidash menu (uidash_custommenu.js)
      let items = {};
      items[button.attr('data-relaxngui-label')] = field.find('option').map((_,o) => ({
        label: $(o).text(),
        text_icon: '<i class="uidash-icon-shift"></i>',
        params: [$(o).val()],
        function_call: (val) => {
          field.set_val(val);
          field[0].dispatchEvent(new Event('change',{ bubbles: true }));
        }
      })).get();
      new CustomMenu(ev).contextmenu(items);
    } else { // input: uidash bubble (uidash_dialogue.js)
      let dlg = $('body > ui-dialogue.relaxngui_compact');
      if (dlg.length == 0) {
        dlg = $('<ui-dialogue class="relaxngui_compact"><label></label><input type="text"/></ui-dialogue>');
        $('body').append(dlg);
      }
      let input = dlg.find('input');
      let old = field.get_val();
      dlg.find('label').text(button.attr('data-relaxngui-label'));
      input.attr('placeholder',field.attr('placeholder') || '');
      input.val(old);
      input.off('.relaxngui').on('input.relaxngui',() => {
        field.set_val(input.val());
      }).on('keydown.relaxngui',(e) => {
        if (e.key == 'Escape') { input.val(old); field.set_val(old); }
        if (e.key == 'Enter' || e.key == 'Escape') { uidash_dialogue_close(dlg); }
      });
      dlg.off('uidash:dialogue_close').one('uidash:dialogue_close',() => {
        field[0].dispatchEvent(new FocusEvent('focusout',{ bubbles: true })); // like leaving the field: onchange
      });
      uidash_dialogue(dlg,button);
      input.trigger('focus');
    }
  });

  // edit fix for contenteditable
  target.unbind('input.relaxngui.ol');
  target.on('input.relaxngui.ol', 'ol[contenteditable]', function (e) {
    $(e.target).parent().find('> br').remove();
    let sel = window.getSelection();
    if (sel.rangeCount == 0) return;
    let r = sel.getRangeAt(0);
    if (r.collapsed && r.startContainer === this) {
      let lastLi = $(this).children('li').last();
      if (lastLi.length) {
        let nr = document.createRange();
        nr.selectNodeContents(lastLi.get(0));
        nr.collapse(false);
        sel.removeAllRanges();
        sel.addRange(nr);
      }
    }
  });

  target.unbind('copy.relaxngui.div');
  target.on('copy.relaxngui.div', 'div[contenteditable]', function (e) {
    e = e.originalEvent;
    var selectedText = window.getSelection();
    var range = selectedText.getRangeAt(0);
    var selectedTextReplacement = range.toString()
    e.clipboardData.setData('text/plain', selectedTextReplacement);
    e.preventDefault(); // default behaviour is to copy any selected text
  });
  target.unbind('copy.relaxngui.ol');
  target.on('copy.relaxngui.ol', 'ol[contenteditable]', function (e) {
    e = e.originalEvent;
    let selectedText = window.getSelection();
    let range = selectedText.getRangeAt(0);
    let con = range.cloneContents();
    let n = document.createElement("ol");
    var selectedTextReplacement = $(n).append(con).get_val();
    e.clipboardData.setData('text/plain', selectedTextReplacement);
    e.preventDefault(); // default behaviour is to copy any selected text
  });

  // Paste fix for contenteditable
  target.unbind('paste.relaxngui.div');
  target.on('paste.relaxngui.div', 'div[contenteditable]', function (e) {
    e.preventDefault();
    if (e.originalEvent.clipboardData) {
      content = (e.originalEvent || e).clipboardData.getData('text/plain');
      document.execCommand('insertText', false, content);
    }
  });
  target.unbind('keydown.relaxngui.ol.undo');
  target.on('keydown.relaxngui.ol.undo', 'ol[contenteditable]', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() == 'z') {
      let ol = $(this);
      let history = ol.attr('data-previous');
      if (history !== undefined && history !== '') {
        e.preventDefault();
        ol.html(history);
        ol.attr('data-previous', '');
      }
    }
  });
  target.unbind('keydown.relaxngui.ol.keep');
  target.on('keydown.relaxngui.ol.keep', 'ol[contenteditable]', function (e) {
    // backspace/delete in the last empty line would remove the li (and the line number)
    if (e.key != 'Backspace' && e.key != 'Delete') return;
    let li = $(this).children('li');
    if (li.length == 1 && li.text() == '') { e.preventDefault(); }
  });
  function insert_plain_ol(ol, content) {
    if (!window.getSelection) return;
    $(ol).attr('data-previous', $(ol).html());
    var selObj = window.getSelection();
    var selRange = selObj.getRangeAt(0);
    let startLi = $(selRange.startContainer.nodeType == 3 ? selRange.startContainer.parentNode : selRange.startContainer).closest('li');
    let endLi = $(selRange.endContainer.nodeType == 3 ? selRange.endContainer.parentNode : selRange.endContainer).closest('li');
    selRange.deleteContents();
    let t = content.split(/\r?\n/);
    let anchor = null;
    let container = null;
    if (t.length > 0) {
      let ft = t.shift();
      let textNode = document.createTextNode(ft);
      selRange.insertNode(textNode);
      container = $(textNode).parent();
      if (container.is('ol')) {
        let prevLi = $(textNode).prev();
        if (prevLi.length && prevLi.is('li')) {
          prevLi.append(textNode);
          anchor = prevLi;
        } else {
          let li = $("<li></li>");
          let s = ft.replace(/ /g,'');
          if (s.length != 0) {
            li.text(ft);
          } else {
            li.html($('<br>'));
          }
          textNode.parentNode.replaceChild(li.get(0), textNode);
          anchor = li;
        }
      } else {
        anchor = container.is('li') ? container : container.closest('li');
      }
    }
    t.forEach((l) => {
      let n = $("<li></li>");
      let s = l.replace(/ /g,'');
      if (s.length != 0) {
        n.text(l);
      } else {
        n.html($('<br>'));
      }
      if (anchor && anchor.length) {
        anchor.after(n);
      } else {
        container.append(n);
      }
      anchor = n;
    });
    if (endLi.length && endLi.get(0) !== startLi.get(0) && anchor && anchor.length) {
      anchor.append(endLi.contents());
      endLi.remove();
    }
    selObj.collapseToStart();
  }
  function select_drop_point(ele, ev) {
    let r = null;
    if (document.caretPositionFromPoint) {
      let p = document.caretPositionFromPoint(ev.clientX, ev.clientY);
      if (p) {
        r = document.createRange();
        r.setStart(p.offsetNode, p.offset);
        r.collapse(true);
      }
    } else if (document.caretRangeFromPoint) {
      r = document.caretRangeFromPoint(ev.clientX, ev.clientY);
    }
    if (!r || !ele.contains(r.startContainer)) {
      r = document.createRange();
      r.selectNodeContents(ele);
      r.collapse(false);
    }
    ele.focus();
    let sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
  }

  target.unbind('paste.relaxngui.ol');
  target.on('paste.relaxngui.ol', 'ol[contenteditable]', function (e) {
    e.preventDefault();
    if (e.originalEvent.clipboardData) {
      insert_plain_ol(this, e.originalEvent.clipboardData.getData('text/plain'));
    }
  });

  let internal_drag = false;
  target.unbind('dragstart.relaxngui');
  target.on('dragstart.relaxngui', '[contenteditable]', function (e) {
    internal_drag = true;
  });
  target.unbind('dragend.relaxngui');
  target.on('dragend.relaxngui', '[contenteditable]', function (e) {
    internal_drag = false;
  });
  target.unbind('drop.relaxngui.div');
  target.on('drop.relaxngui.div', 'div[contenteditable]', function (e) {
    if (internal_drag) return;
    let dt = e.originalEvent.dataTransfer;
    if (!dt) return;
    e.preventDefault();
    let content = dt.getData('text/plain');
    if (content) {
      select_drop_point(this, e.originalEvent);
      document.execCommand('insertText', false, content);
    }
  });
  target.unbind('drop.relaxngui.ol');
  target.on('drop.relaxngui.ol', 'ol[contenteditable]', function (e) {
    if (internal_drag) return;
    let dt = e.originalEvent.dataTransfer;
    if (!dt) return;
    e.preventDefault();
    let content = dt.getData('text/plain');
    if (content) {
      select_drop_point(this, e.originalEvent);
      insert_plain_ol(this, content);
    }
  });
};
