package com.sanjay.moodmix;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Build;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Native, responsive privacy cover. No private content or authentication implementation. */
final class LockScreenView extends ScrollView {
    static final int BACKGROUND=Color.rgb(35,31,57);
    private static final int WHITE=Color.rgb(250,248,242);
    private static final int MUTED=Color.rgb(210,205,233);
    private static final int LIME=Color.rgb(222,246,166);
    private final float density;
    private final Button biometricButton,credentialButton;
    private final TextView method;

    LockScreenView(Context context, View.OnClickListener biometricAction, View.OnClickListener credentialAction) {
        super(context);
        density=context.getResources().getDisplayMetrics().density;
        setFillViewport(true);
        setVerticalScrollBarEnabled(false);
        setOverScrollMode(OVER_SCROLL_NEVER);
        GradientDrawable surface=new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{BACKGROUND,Color.rgb(49,43,83),Color.rgb(31,28,52)});
        setBackground(surface);

        FrameLayout stage=new FrameLayout(context);
        stage.setPadding(dp(24),dp(32),dp(24),dp(32));
        addView(stage,new ScrollView.LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT));

        LinearLayout column=new LinearLayout(context){
            @Override protected void onMeasure(int widthSpec,int heightSpec){
                int width=Math.min(View.MeasureSpec.getSize(widthSpec),dp(420));
                super.onMeasure(View.MeasureSpec.makeMeasureSpec(width,View.MeasureSpec.EXACTLY),heightSpec);
            }
        };
        column.setOrientation(LinearLayout.VERTICAL);
        column.setGravity(Gravity.CENTER_HORIZONTAL);
        FrameLayout.LayoutParams columnParams=new FrameLayout.LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT,Gravity.CENTER);
        stage.addView(column,columnParams);

        LinearLayout brand=new LinearLayout(context);
        brand.setGravity(Gravity.CENTER);
        ImageView icon=new ImageView(context);
        icon.setImageResource(R.drawable.ic_moodmix);
        icon.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        brand.addView(icon,new LinearLayout.LayoutParams(dp(34),dp(34)));
        TextView wordmark=text("moodmix.",23,WHITE,true);
        wordmark.setLetterSpacing(-0.03f);
        LinearLayout.LayoutParams wordmarkParams=new LinearLayout.LayoutParams(LayoutParams.WRAP_CONTENT,LayoutParams.WRAP_CONTENT);
        wordmarkParams.setMarginStart(dp(9));
        brand.addView(wordmark,wordmarkParams);
        addRow(column,brand,LayoutParams.WRAP_CONTENT,LayoutParams.WRAP_CONTENT,0);

        View emblem=new LockEmblem(context);
        emblem.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        addRow(column,emblem,dp(132),dp(132),28);

        TextView title=text("Your moments,\njust for you.",34,WHITE,true);
        title.setLetterSpacing(-0.035f);
        title.setLineSpacing(dp(2),1f);
        if(Build.VERSION.SDK_INT>=28)title.setAccessibilityHeading(true);
        addRow(column,title,LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT,19);

        TextView description=text("MoodMix is locked. Your memories and reflections stay private.",16,MUTED,false);
        description.setLineSpacing(dp(4),1f);
        addRow(column,description,LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT,14);

        LinearLayout card=new LinearLayout(context);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setGravity(Gravity.CENTER_HORIZONTAL);
        card.setPadding(dp(20),dp(20),dp(20),dp(20));
        GradientDrawable cardBackground=rounded(Color.rgb(63,56,100),24);
        cardBackground.setStroke(dp(1),Color.rgb(88,80,128));
        card.setBackground(cardBackground);
        addRow(column,card,LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT,24);

        biometricButton=actionButton(context,"Unlock with biometrics",biometricAction);
        addRow(card,biometricButton,LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT,0);
        credentialButton=actionButton(context,"Use PIN, pattern or password",credentialAction);
        addRow(card,credentialButton,LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT,10);
        method=text("",13,MUTED,false);
        method.setLineSpacing(dp(3),1f);
        addRow(card,method,LayoutParams.MATCH_PARENT,LayoutParams.WRAP_CONTENT,12);
        setBiometricAvailable(false);
    }

    private Button actionButton(Context context,String label,View.OnClickListener listener){
        Button button=new Button(context);
        button.setText(label);button.setAllCaps(false);button.setTextSize(16);
        button.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
        button.setGravity(Gravity.CENTER);button.setPadding(dp(14),dp(13),dp(14),dp(13));
        button.setMinHeight(dp(56));button.setMinimumHeight(dp(56));
        button.setStateListAnimator(null);button.setBackgroundTintList(null);
        button.setOnClickListener(listener);
        return button;
    }
    private void styleAction(Button button,boolean primary){
        GradientDrawable shape=rounded(primary?LIME:Color.rgb(63,56,100),18);
        if(!primary)shape.setStroke(dp(1),Color.rgb(150,141,199));
        button.setTextColor(primary?Color.rgb(34,31,53):WHITE);
        button.setBackground(new RippleDrawable(ColorStateList.valueOf(primary?0x33221f35:0x33FFFFFF),shape,null));
    }
    void setBiometricAvailable(boolean available){
        biometricButton.setVisibility(available?VISIBLE:GONE);
        styleAction(biometricButton,true);
        styleAction(credentialButton,!available);
        LinearLayout.LayoutParams params=(LinearLayout.LayoutParams)credentialButton.getLayoutParams();
        params.topMargin=available?dp(10):0;credentialButton.setLayoutParams(params);
        method.setText("Authenticated by Android. MoodMix never sees your credentials.");
    }

    private int dp(float value){return Math.round(value*density);}
    private GradientDrawable rounded(int color,int radius){
        GradientDrawable shape=new GradientDrawable();
        shape.setColor(color);
        shape.setCornerRadius(dp(radius));
        return shape;
    }
    private TextView text(String value,int sp,int color,boolean bold){
        TextView t=new TextView(getContext());
        t.setText(value);t.setTextSize(sp);t.setTextColor(color);t.setGravity(Gravity.CENTER);
        t.setTypeface(Typeface.create(bold?"sans-serif-medium":"sans-serif",Typeface.NORMAL));
        return t;
    }
    private void addRow(LinearLayout parent,View child,int width,int height,int top){
        LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(width,height);
        p.topMargin=dp(top);
        parent.addView(child,p);
    }

    private static final class LockEmblem extends View {
        private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
        LockEmblem(Context context){super(context);}
        @Override protected void onDraw(Canvas canvas){
            super.onDraw(canvas);
            float side=Math.min(getWidth(),getHeight()),scale=side/146f;
            canvas.save();
            canvas.translate((getWidth()-side)/2f,(getHeight()-side)/2f);
            canvas.scale(scale,scale);
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(0x225F57B3);canvas.drawCircle(73,73,72,paint);
            paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(1);
            paint.setColor(0x665F57B3);canvas.drawCircle(73,73,71.5f,paint);
            paint.setColor(0x998D83DA);canvas.drawCircle(73,73,59f,paint);
            paint.setStyle(Paint.Style.FILL);
            paint.setColor(Color.rgb(99,89,181));canvas.drawCircle(73,73,49f,paint);
            // Rounded padlock and shackle.
            paint.setColor(WHITE);paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(5f);paint.setStrokeCap(Paint.Cap.ROUND);paint.setStrokeJoin(Paint.Join.ROUND);
            canvas.drawArc(new RectF(59,43,87,74),180,180,false,paint);
            canvas.drawLine(59,58,59,68,paint);canvas.drawLine(87,58,87,68,paint);
            canvas.drawRoundRect(new RectF(51,67,95,103),10,10,paint);
            paint.setStyle(Paint.Style.FILL);paint.setColor(LIME);
            canvas.drawCircle(73,82,3.5f,paint);
            canvas.drawRoundRect(new RectF(71.4f,82,74.6f,92),1.6f,1.6f,paint);
            canvas.restore();
        }
    }
}
